//go:build !darwin && !linux

package metrics

func getHostMemory() (total uint64, available uint64) {
	return 0, 0
}

func getProcessRSS() uint64 {
	return 0
}

func getCPUTicks() (total uint64, idle uint64) {
	return 0, 0
}
