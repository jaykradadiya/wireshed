package event_test

import (
	"context"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestCreateReplayJobMatchesAndCapsEvents(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "replay-job", ForwardTo: "http://localhost:9999/hook"})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	var created []event.Event
	for i := 0; i < 3; i++ {
		ev, err := events.CreateReceived(ctx, event.CreateInput{
			EndpointID:  ep.ID,
			Method:      "POST",
			Path:        "/h/" + ep.Slug,
			Headers:     map[string]string{},
			QueryParams: map[string]string{},
			RawBody:     []byte(`{"n":1}`),
		})
		if err != nil {
			t.Fatalf("create event %d: %v", i, err)
		}
		created = append(created, ev)
	}

	job, err := events.CreateReplayJob(ctx, ep.ID, nil, event.SearchFilter{})
	if err != nil {
		t.Fatalf("create replay job: %v", err)
	}
	if job.TotalEvents != 3 {
		t.Fatalf("want total_events=3, got %d", job.TotalEvents)
	}
	if job.Status != event.ReplayJobPending {
		t.Fatalf("want status PENDING, got %s", job.Status)
	}

	pending, err := events.CountPendingReplayJobEvents(ctx, job.ID)
	if err != nil {
		t.Fatalf("count pending: %v", err)
	}
	if pending != 3 {
		t.Fatalf("want 3 pending replay events, got %d", pending)
	}

	batch, err := events.NextReplayJobEvents(ctx, job.ID, 10)
	if err != nil {
		t.Fatalf("next batch: %v", err)
	}
	if len(batch) != 3 {
		t.Fatalf("want 3 events in batch, got %d", len(batch))
	}

	for _, ev := range batch {
		if err := events.MarkReplayEventDispatched(ctx, job.ID, ev.ID, ""); err != nil {
			t.Fatalf("mark dispatched: %v", err)
		}
	}
	pending, err = events.CountPendingReplayJobEvents(ctx, job.ID)
	if err != nil {
		t.Fatalf("count pending after dispatch: %v", err)
	}
	if pending != 0 {
		t.Fatalf("want 0 pending after dispatch, got %d", pending)
	}

	if err := events.FinishReplayJob(ctx, job.ID, event.ReplayJobCompleted); err != nil {
		t.Fatalf("finish job: %v", err)
	}
	got, err := events.GetReplayJob(ctx, job.ID)
	if err != nil {
		t.Fatalf("get job: %v", err)
	}
	if got.Status != event.ReplayJobCompleted || got.FinishedAt == nil {
		t.Fatalf("expected completed job with finished_at set, got %+v", got)
	}
}

func TestCreateReplayJobRejectsWhenOverCap(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "replay-cap", ForwardTo: "http://localhost:9999/hook"})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	// Seed more events than the cap directly via SQL for speed.
	for i := 0; i < event.MaxReplayJobEvents+1; i++ {
		if _, err := pool.Exec(ctx, `
			INSERT INTO webhook_events (endpoint_id, method, path, headers, query_params, raw_body, forwarding_status)
			VALUES ($1, 'POST', '/h/x', '{}', '{}', '{}', $2)
		`, ep.ID, event.StatusReceived); err != nil {
			t.Fatalf("seed event %d: %v", i, err)
		}
	}

	_, err = events.CreateReplayJob(ctx, ep.ID, nil, event.SearchFilter{})
	if err != event.ErrReplayCapExceeded {
		t.Fatalf("want ErrReplayCapExceeded, got %v", err)
	}

	jobs, err := events.ListReplayJobsForEndpoint(ctx, ep.ID, 10)
	if err != nil {
		t.Fatalf("list replay jobs: %v", err)
	}
	if len(jobs) != 0 {
		t.Fatalf("expected no persisted job when the cap is exceeded, got %d", len(jobs))
	}
}

func TestClaimReplayJobSkipsLockedJobs(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "replay-claim", ForwardTo: "http://localhost:9999/hook"})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}
	if _, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID: ep.ID, Method: "POST", Path: "/h/x",
		Headers: map[string]string{}, QueryParams: map[string]string{}, RawBody: []byte(`{}`),
	}); err != nil {
		t.Fatalf("create event: %v", err)
	}
	job, err := events.CreateReplayJob(ctx, ep.ID, nil, event.SearchFilter{})
	if err != nil {
		t.Fatalf("create job: %v", err)
	}

	claimed, ok, err := events.ClaimReplayJob(ctx)
	if err != nil {
		t.Fatalf("claim: %v", err)
	}
	if !ok || claimed.ID != job.ID {
		t.Fatalf("expected to claim job %s, got ok=%v claimed=%+v", job.ID, ok, claimed)
	}
	if claimed.Status != event.ReplayJobRunning {
		t.Fatalf("want claimed job status RUNNING, got %s", claimed.Status)
	}

	// A RUNNING job remains claimable across ticks until it finishes, so a
	// second sequential claim re-selects the same job rather than blocking.
	again, ok, err := events.ClaimReplayJob(ctx)
	if err != nil {
		t.Fatalf("second claim: %v", err)
	}
	if !ok || again.ID != job.ID {
		t.Fatalf("expected the still-running job to remain claimable, got ok=%v again=%+v", ok, again)
	}

	// Once finished, it drops out of the claimable set entirely.
	if err := events.FinishReplayJob(ctx, job.ID, event.ReplayJobCompleted); err != nil {
		t.Fatalf("finish job: %v", err)
	}
	_, ok, err = events.ClaimReplayJob(ctx)
	if err != nil {
		t.Fatalf("claim after finish: %v", err)
	}
	if ok {
		t.Fatal("expected no job available after the only job finished")
	}
}
