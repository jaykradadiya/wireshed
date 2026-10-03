//go:build unix

package metrics

import "syscall"

func getDiskUsage() (total uint64, available uint64) {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(".", &stat); err == nil {
		total = uint64(stat.Blocks) * uint64(stat.Bsize)
		available = uint64(stat.Bavail) * uint64(stat.Bsize)
		return total, available
	}
	return 0, 0
}
