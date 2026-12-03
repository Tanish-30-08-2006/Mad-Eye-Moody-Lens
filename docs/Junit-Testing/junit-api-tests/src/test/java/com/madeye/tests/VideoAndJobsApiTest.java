package com.madeye.tests;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

@DisplayName("Video processing and asynchronous job API")
class VideoAndJobsApiTest {

    @Test
    @DisplayName("Video submission returns 202 and the job can be polled to completion")
    void videoSubmissionCreatesPollableJob(@TempDir Path tempDir) throws Exception {
        Path video = tempDir.resolve("junit-video.mp4");
        createVideoWithFfmpeg(video);

        HttpResponse<String> submitted = ApiSupport.postMultipart(
                "/api/v1/analyze/video",
                ApiSupport.parts(ApiSupport.file("file", "junit-video.mp4", "video/mp4",
                        java.nio.file.Files.readAllBytes(video)))
        );
        assertEquals(202, submitted.statusCode(), submitted.body());
        assertTrue(submitted.body().contains("\"job_id\""), submitted.body());

        Matcher matcher = Pattern.compile("\\\"job_id\\\"\\s*:\\s*\\\"([^\\\"]+)\\\"").matcher(submitted.body());
        assertTrue(matcher.find(), "No job_id in response: " + submitted.body());
        String jobId = matcher.group(1);

        long deadline = System.nanoTime() + java.time.Duration.ofSeconds(90).toNanos();
        HttpResponse<String> polled;
        while (true) {
            polled = ApiSupport.get("/api/v1/jobs/" + jobId);
            assertEquals(200, polled.statusCode(), polled.body());
            if (polled.body().contains("\"status\":\"done\"")
                    || polled.body().contains("\"status\":\"failed\"")) {
                break;
            }
            if (System.nanoTime() >= deadline) {
                fail("Video job did not finish within 90 seconds. Last response: " + polled.body());
            }
            Thread.sleep(500);
        }
        assertTrue(polled.body().contains("\"status\":\"done\""), polled.body());
        assertTrue(polled.body().contains("\"media_type\":\"video\""), polled.body());
    }

    @Test
    @DisplayName("Unknown job identifiers return HTTP 404")
    void unknownJobReturnsNotFound() throws Exception {
        HttpResponse<String> response = ApiSupport.get("/api/v1/jobs/00000000000000000000000000000000");
        ApiSupport.assertError(response, 404);
    }

    private static void createVideoWithFfmpeg(Path output) throws IOException, InterruptedException {
        Process process;
        try {
            process = new ProcessBuilder(
                    "ffmpeg", "-y", "-loglevel", "error",
                    "-f", "lavfi", "-i", "testsrc=duration=2:size=320x240:rate=12",
                    "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
                    "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                    output.toString())
                    .redirectErrorStream(true)
                    .start();
        } catch (IOException missingFfmpeg) {
            assumeTrue(false, "ffmpeg is required for the video API integration test: " + missingFfmpeg);
            return;
        }
        boolean finished = process.waitFor(30, java.util.concurrent.TimeUnit.SECONDS);
        if (!finished) {
            process.destroyForcibly();
            fail("ffmpeg did not produce the short integration-test fixture within 30 seconds.");
        }
        assertEquals(0, process.exitValue(), "ffmpeg failed to generate the video fixture.");
        assertTrue(java.nio.file.Files.exists(output) && java.nio.file.Files.size(output) > 0,
                "ffmpeg did not create a video fixture.");
    }
}
