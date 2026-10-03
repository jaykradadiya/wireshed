//go:build !unix

package metrics

func getDiskUsage() (total uint64, available uint64) {
	return 0, 0
}
