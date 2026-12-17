package fm.giro.diario;

import android.app.job.*;
import android.content.*;
import java.util.concurrent.*;

public final class ListenJob extends JobService {
    static final ExecutorService queue = Executors.newSingleThreadExecutor();
    private static final int ID = 410;
    private Future<?> task;

    static boolean configure(Context context, boolean enabled) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (!enabled) {
            scheduler.cancel(ID);
            return false;
        }
        JobInfo job = new JobInfo.Builder(ID, new ComponentName(context, ListenJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
            .setRequiresBatteryNotLow(true).setPeriodic(3600000L).setPersisted(true).build();
        return scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS;
    }

    @Override public boolean onStartJob(JobParameters params) {
        task = queue.submit(() -> {
            try (History history = new History(this)) {
                ListenBrainz client = new ListenBrainz(this, history);
                if (!client.status().optString("user").isEmpty()) client.sync(null, false);
            } catch (Exception ignored) {
                // Retry at the next scheduled interval.
            } finally {
                if (!Thread.currentThread().isInterrupted()) jobFinished(params, false);
            }
        });
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (task != null) task.cancel(true);
        return false;
    }
}
