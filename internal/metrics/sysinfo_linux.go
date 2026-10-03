//go:build linux

package metrics

import (
	"bufio"
	"os"
	"strconv"
	"strings"
)

func getHostMemory() (total uint64, available uint64) {
	// 1. Check Linux cgroup v2 memory limits (Docker / Kubernetes default)
	if data, err := os.ReadFile("/sys/fs/cgroup/memory.max"); err == nil {
		trimmed := strings.TrimSpace(string(data))
		if trimmed != "" && trimmed != "max" {
			if limit, err := strconv.ParseUint(trimmed, 10, 64); err == nil && limit > 0 {
				total = limit
				if curData, err := os.ReadFile("/sys/fs/cgroup/memory.current"); err == nil {
					if usage, err := strconv.ParseUint(strings.TrimSpace(string(curData)), 10, 64); err == nil {
						if usage <= total {
							available = total - usage
						}
						return total, available
					}
				}
			}
		}
	}

	// 2. Check Linux cgroup v1 memory limits
	if data, err := os.ReadFile("/sys/fs/cgroup/memory/memory.limit_in_bytes"); err == nil {
		trimmed := strings.TrimSpace(string(data))
		if limit, err := strconv.ParseUint(trimmed, 10, 64); err == nil && limit > 0 && limit < (1<<60) {
			total = limit
			if curData, err := os.ReadFile("/sys/fs/cgroup/memory/memory.usage_in_bytes"); err == nil {
				if usage, err := strconv.ParseUint(strings.TrimSpace(string(curData)), 10, 64); err == nil {
					if usage <= total {
						available = total - usage
					}
					return total, available
				}
			}
		}
	}

	// 3. Fallback to /proc/meminfo for bare-metal or unlimited containers
	file, err := os.Open("/proc/meminfo")
	if err != nil {
		return 0, 0
	}
	defer file.Close()

	var memTotal, memAvailable, memFree, buffers, cached uint64
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		parts := strings.Fields(scanner.Text())
		if len(parts) < 2 {
			continue
		}
		val, _ := strconv.ParseUint(parts[1], 10, 64)
		valBytes := val * 1024
		switch parts[0] {
		case "MemTotal:":
			memTotal = valBytes
		case "MemAvailable:":
			memAvailable = valBytes
		case "MemFree:":
			memFree = valBytes
		case "Buffers:":
			buffers = valBytes
		case "Cached:":
			cached = valBytes
		}
	}
	if memAvailable == 0 {
		memAvailable = memFree + buffers + cached
	}
	return memTotal, memAvailable
}

func getProcessRSS() uint64 {
	data, err := os.ReadFile("/proc/self/statm")
	if err != nil {
		return 0
	}
	fields := strings.Fields(string(data))
	if len(fields) >= 2 {
		if pages, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
			return pages * uint64(os.Getpagesize())
		}
	}
	return 0
}

func getCPUTicks() (total uint64, idle uint64) {
	data, err := os.ReadFile("/proc/stat")
	if err != nil {
		return 0, 0
	}
	lines := strings.Split(string(data), "\n")
	for _, line := range lines {
		if strings.HasPrefix(line, "cpu ") {
			fields := strings.Fields(line)[1:]
			var sum uint64
			for _, f := range fields {
				val, _ := strconv.ParseUint(f, 10, 64)
				sum += val
			}
			var idleTicks, ioWaitTicks uint64
			if len(fields) >= 4 {
				idleTicks, _ = strconv.ParseUint(fields[3], 10, 64)
			}
			if len(fields) >= 5 {
				ioWaitTicks, _ = strconv.ParseUint(fields[4], 10, 64)
			}
			return sum, idleTicks + ioWaitTicks
		}
	}
	return 0, 0
}
