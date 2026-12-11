import {it} from 'vitest';
import {runTrashPurgeBenchmark} from './m3-trash-purge-benchmark';
it.runIf(Boolean(process.env.LUMINA_TRASH_BENCHMARK))('measures isolated per-file and batched recycle-bin cleanup',async()=>{await runTrashPurgeBenchmark(process.env.LUMINA_TRASH_BENCHMARK);},60000);
