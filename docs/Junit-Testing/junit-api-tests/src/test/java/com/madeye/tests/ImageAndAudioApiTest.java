package com.madeye.tests;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Image and audio analysis API")
class ImageAndAudioApiTest {

    @Test
    @DisplayName("Valid PNG upload returns a structured image analysis")
    void validImageReturnsAnalysis() throws Exception {
        HttpResponse<String> response = ApiSupport.postMultipart(
                "/api/v1/analyze/image",
                ApiSupport.parts(ApiSupport.file("file", "junit-image.png", "image/png", ApiSupport.pngBytes()))
        );
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"media_type\":\"image\""), response.body());
        assertTrue(response.body().contains("\"verdict\""), response.body());
        assertTrue(response.body().contains("\"fake_probability\""), response.body());
        assertTrue(response.body().contains("\"analysis_id\""), response.body());
    }

    @Test
    @DisplayName("Image endpoint rejects content that is not a decodable image")
    void invalidImageIsRejected() throws Exception {
        HttpResponse<String> response = ApiSupport.postMultipart(
                "/api/v1/analyze/image",
                ApiSupport.parts(ApiSupport.file("file", "not-an-image.png", "image/png",
                        "not an actual image".getBytes(java.nio.charset.StandardCharsets.UTF_8)))
        );
        ApiSupport.assertError(response, 415);
    }

    @Test
    @DisplayName("Valid one-second WAV upload returns synthetic-speech analysis")
    void validAudioReturnsAnalysis() throws Exception {
        HttpResponse<String> response = ApiSupport.postMultipart(
                "/api/v1/analyze/audio",
                ApiSupport.parts(ApiSupport.file("file", "junit-audio.wav", "audio/wav", ApiSupport.wavBytes()))
        );
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"media_type\":\"audio\""), response.body());
        assertTrue(response.body().contains("synthetic_speech"), response.body());
        assertTrue(response.body().contains("\"segments\""), response.body());
    }

    @Test
    @DisplayName("Audio endpoint rejects PNG bytes masquerading as WAV")
    void audioEndpointRejectsImageBytes() throws Exception {
        HttpResponse<String> response = ApiSupport.postMultipart(
                "/api/v1/analyze/audio",
                ApiSupport.parts(ApiSupport.file("file", "image-as-audio.wav", "audio/wav", ApiSupport.pngBytes()))
        );
        ApiSupport.assertError(response, 415);
    }
}
