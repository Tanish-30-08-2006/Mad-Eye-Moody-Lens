package com.madeye.tests;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Operations and model-catalogue API")
class HealthAndModelsApiTest {

    @Test
    @DisplayName("GET /api/v1/health returns liveness and security headers")
    void healthEndpointReturnsOk() throws Exception {
        HttpRequest request = HttpRequest.newBuilder(ApiSupport.uri("/api/v1/health"))
                .header("X-Request-ID", "junit-health-001")
                .GET()
                .build();
        HttpResponse<String> response = ApiSupport.CLIENT.send(request, HttpResponse.BodyHandlers.ofString());

        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"status\":\"ok\""), response.body());
        assertEquals("junit-health-001", response.headers().firstValue("X-Request-ID").orElse(""));
        assertEquals("nosniff", response.headers().firstValue("X-Content-Type-Options").orElse(""));
        assertEquals("DENY", response.headers().firstValue("X-Frame-Options").orElse(""));
    }

    @Test
    @DisplayName("GET /api/v1/ready confirms database, Redis, storage and workers")
    void readinessEndpointReturnsReady() throws Exception {
        HttpResponse<String> response = ApiSupport.get("/api/v1/ready");
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"status\":\"ready\""), response.body());
        assertTrue(response.body().contains("\"workers\""), response.body());
    }

    @Test
    @DisplayName("GET /api/v1/models lists all registered detector keys")
    void modelCatalogueContainsFourMediaKeys() throws Exception {
        HttpResponse<String> response = ApiSupport.get("/api/v1/models");
        assertEquals(200, response.statusCode(), response.body());
        for (String key : new String[]{"image", "face", "audio", "video"}) {
            assertTrue(response.body().contains("\"key\":\"" + key + "\""), response.body());
        }
    }
}
