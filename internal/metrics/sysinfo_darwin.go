//go:build darwin

package metrics

import (
	"syscall"
)

func getHostMemory() (total uint64, available uint64) {
	s, err := syscall.Sysctl("hw.memsize")
	if err == nil && len(s) == 8 {
		var mem uint64
		for i := 0; i < 8; i++ {
			mem |= uint64(s[i]) << (8 * i)
		}
		return mem, mem / 2
	}
	return 0, 0
}

func getProcessRSS() uint64 {
	return 0
}

func getCPUTicks() (total uint64, idle uint64) {
	return 0, 0
}
