package com.madeye.tests;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Duplicate detection and authentication API")
class DuplicateAndAuthApiTest {

    @Test
    @DisplayName("Two byte-identical images are returned in an exact duplicate group")
    void exactDuplicateImagesAreGrouped() throws Exception {
        byte[] image = ApiSupport.pngBytes();
        HttpResponse<String> response = ApiSupport.postMultipart(
                "/api/v1/duplicate-detection/compare",
                ApiSupport.parts(
                        ApiSupport.file("files", "original.png", "image/png", image),
                        ApiSupport.file("files", "copy.png", "image/png", image)
                )
        );
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"success\":true"), response.body());
        assertTrue(response.body().contains("\"exact_duplicate_groups\""), response.body());
        assertTrue(response.body().contains("\"exact_duplicate_pairs\":1"), response.body());
    }

    @Test
    @DisplayName("Duplicate comparison rejects fewer than two images")
    void duplicateComparisonRejectsSingleImage() throws Exception {
        HttpResponse<String> response = ApiSupport.postMultipart(
                "/api/v1/duplicate-detection/compare",
                ApiSupport.parts(ApiSupport.file("files", "only.png", "image/png", ApiSupport.pngBytes()))
        );
        ApiSupport.assertError(response, 400);
    }

    @Test
    @DisplayName("Unauthenticated caller receives the documented anonymous public profile")
    void anonymousUserGetsPublicContext() throws Exception {
        HttpResponse<String> response = ApiSupport.get("/api/v1/auth/me");
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"role\":\"public\""), response.body());
        assertTrue(response.body().contains("\"is_anonymous\":true"), response.body());
    }

    @Test
    @DisplayName("Anonymous caller is denied journalist-only endpoint")
    void journalistEndpointRequiresAuthentication() throws Exception {
        HttpResponse<String> response = ApiSupport.get("/api/v1/auth/protected/journalist");
        ApiSupport.assertError(response, 401);
    }

    @Test
    @DisplayName("Self-registration cannot assign a privileged government role")
    void privilegedSelfRegistrationIsRejected() throws Exception {
        HttpResponse<String> response = ApiSupport.postJson(
                "/api/v1/auth/register",
                "{\"email\":\"junit-attacker@example.org\","
                        + "\"password\":\"StrongPassword123!\",\"role\":\"govt_officer\"}"
        );
        ApiSupport.assertError(response, 403);
    }
}
