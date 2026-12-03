package com.madeye.tests;

import org.junit.jupiter.api.Assertions;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Shared HTTP and deterministic media-fixture helpers for black-box API tests. */
final class ApiSupport {
    static final String BASE_URL = System.getProperty("api.baseUrl", "http://127.0.0.1:8000")
            .replaceAll("/$", "");
    static final HttpClient CLIENT = HttpClient.newBuilder()
            // The API is exposed over plain HTTP by the local Docker test stack.
            // Pin HTTP/1.1 so the client does not attempt an h2c protocol upgrade
            // against the Uvicorn/Gunicorn HTTP listener.
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(8))
            .build();
    static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(100);

    private ApiSupport() {}

    static HttpResponse<String> get(String path) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(uri(path))
                .timeout(REQUEST_TIMEOUT)
                .GET()
                .build();
        return CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
    }

    static HttpResponse<String> postJson(String path, String json) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(uri(path))
                .timeout(REQUEST_TIMEOUT)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                .build();
        return CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
    }

    static HttpResponse<String> postMultipart(String path, List<Part> parts)
            throws IOException, InterruptedException {
        String boundary = "----MMLJUnit" + UUID.randomUUID().toString().replace("-", "");
        byte[] body = multipartBody(boundary, parts);
        HttpRequest request = HttpRequest.newBuilder(uri(path))
                .timeout(REQUEST_TIMEOUT)
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                .build();
        return CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
    }

    static URI uri(String path) {
        return URI.create(BASE_URL + (path.startsWith("/") ? path : "/" + path));
    }

    static Part file(String field, String filename, String contentType, byte[] bytes) {
        return new Part(field, filename, contentType, bytes);
    }

    static byte[] pngBytes() {
        try {
            BufferedImage image = new BufferedImage(96, 96, BufferedImage.TYPE_INT_RGB);
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    image.setRGB(x, y, new Color((x * 3) % 256, (y * 5) % 256, ((x + y) * 2) % 256).getRGB());
                }
            }
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            if (!ImageIO.write(image, "png", output)) {
                throw new IllegalStateException("No PNG ImageIO writer is installed.");
            }
            return output.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("Unable to generate PNG fixture", exception);
        }
    }

    /** Creates a one-second, mono, 16 kHz PCM WAV fixture without external media tools. */
    static byte[] wavBytes() {
        int sampleRate = 16_000;
        int seconds = 1;
        int samples = sampleRate * seconds;
        int dataBytes = samples * 2;
        ByteBuffer buffer = ByteBuffer.allocate(44 + dataBytes).order(ByteOrder.LITTLE_ENDIAN);
        buffer.put("RIFF".getBytes(StandardCharsets.US_ASCII));
        buffer.putInt(36 + dataBytes);
        buffer.put("WAVE".getBytes(StandardCharsets.US_ASCII));
        buffer.put("fmt ".getBytes(StandardCharsets.US_ASCII));
        buffer.putInt(16);
        buffer.putShort((short) 1);
        buffer.putShort((short) 1);
        buffer.putInt(sampleRate);
        buffer.putInt(sampleRate * 2);
        buffer.putShort((short) 2);
        buffer.putShort((short) 16);
        buffer.put("data".getBytes(StandardCharsets.US_ASCII));
        buffer.putInt(dataBytes);
        for (int i = 0; i < samples; i++) {
            double value = 0.12 * Math.sin(2.0 * Math.PI * 220.0 * i / sampleRate);
            buffer.putShort((short) (value * Short.MAX_VALUE));
        }
        return buffer.array();
    }

    private static byte[] multipartBody(String boundary, List<Part> parts) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        for (Part part : parts) {
            write(output, "--" + boundary + "\r\n");
            String disposition = "Content-Disposition: form-data; name=\"" + part.name() + "\"";
            if (part.filename() != null) {
                disposition += "; filename=\"" + part.filename().replace("\"", "") + "\"";
            }
            write(output, disposition + "\r\n");
            if (part.contentType() != null) {
                write(output, "Content-Type: " + part.contentType() + "\r\n");
            }
            write(output, "\r\n");
            output.write(part.value());
            write(output, "\r\n");
        }
        write(output, "--" + boundary + "--\r\n");
        return output.toByteArray();
    }

    private static void write(ByteArrayOutputStream output, String text) throws IOException {
        output.write(text.getBytes(StandardCharsets.UTF_8));
    }

    static List<Part> parts(Part... parts) {
        List<Part> result = new ArrayList<>();
        for (Part part : parts) result.add(part);
        return result;
    }

    static void assertError(HttpResponse<String> response, int status) {
        Assertions.assertEquals(status, response.statusCode(), response.body());
        Assertions.assertTrue(response.body().contains("\"error\""), response.body());
    }

    record Part(String name, String filename, String contentType, byte[] value) {}
}
