// Command loadtest posts webhooks to one endpoint and reports throughput and
// response times. Point it only at a server you run yourself.
//
//	go run ./cmd/loadtest -url http://localhost:8080/h/<slug> -c 10 -d 10s
package main

import (
	"bytes"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"time"
)

const bodyTemplate = `{"type":"order.paid","pad":"%s"}`

type result struct {
	times []time.Duration
	codes map[string]int
}

func main() {
	url := flag.String("url", "", "webhook URL to post to")
	workers := flag.Int("c", 10, "senders running at once")
	duration := flag.Duration("d", 10*time.Second, "how long to send")
	size := flag.Int("size", 1024, "body size in bytes")
	flag.Parse()
	if *url == "" || *workers < 1 {
		flag.Usage()
		os.Exit(2)
	}
	pad := max(*size-len(bodyTemplate)+2, 0)
	body := []byte(fmt.Sprintf(bodyTemplate, strings.Repeat("x", pad)))
	client := &http.Client{
		Timeout:   30 * time.Second,
		Transport: &http.Transport{MaxIdleConnsPerHost: *workers, MaxConnsPerHost: *workers},
	}

	results := make([]result, *workers)
	var wg sync.WaitGroup
	start := time.Now()
	for i := range results {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = send(client, *url, body, start.Add(*duration))
		}()
	}
	wg.Wait()
	report(results, *workers, time.Since(start))
}

func send(client *http.Client, url string, body []byte, until time.Time) result {
	r := result{codes: map[string]int{}}
	for time.Now().Before(until) {
		started := time.Now()
		res, err := client.Post(url, "application/json", bytes.NewReader(body))
		if err != nil {
			r.codes["error"]++
			continue
		}
		_, _ = io.Copy(io.Discard, res.Body)
		_ = res.Body.Close()
		r.codes[res.Status]++
		r.times = append(r.times, time.Since(started))
	}
	return r
}

func report(results []result, workers int, elapsed time.Duration) {
	var times []time.Duration
	codes := map[string]int{}
	for _, r := range results {
		times = append(times, r.times...)
		for code, n := range r.codes {
			codes[code] += n
		}
	}
	if len(times) == 0 {
		fmt.Println("no responses:", codes)
		os.Exit(1)
	}
	sort.Slice(times, func(i, j int) bool { return times[i] < times[j] })
	at := func(q float64) time.Duration {
		return times[int(q*float64(len(times)-1))].Round(10 * time.Microsecond)
	}
	fmt.Printf("c=%d n=%d rps=%.0f p50=%v p95=%v p99=%v codes=%v\n",
		workers, len(times), float64(len(times))/elapsed.Seconds(), at(.50), at(.95), at(.99), codes)
}
