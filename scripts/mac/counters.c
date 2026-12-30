// Read aggregate resource counters for the process IDs selected by the caller.
#include <stdio.h>
#include <stdlib.h>
#include <libproc.h>
#include <mach/mach_time.h>
#include <sys/resource.h>

int main(int argc, char **argv) {
    mach_timebase_info_data_t t;
    mach_timebase_info(&t);
    const double seconds = (double)t.numer / t.denom / 1e9;
    for (int i = 1; i < argc; i++) {
        int pid = atoi(argv[i]);
        struct rusage_info_v6 a = {0};
        if (proc_pid_rusage(pid, RUSAGE_INFO_V6, (rusage_info_t *)&a)) {
            perror("rusage");
            return 1;
        }
        printf("%d %.8f %.8f %.4f %llu %llu\n", pid,
            (a.ri_user_time + a.ri_system_time) * seconds,
            a.ri_energy_nj / 1e9, a.ri_phys_footprint / 1048576.,
            a.ri_interrupt_wkups, a.ri_proc_start_abstime);
    }
}
