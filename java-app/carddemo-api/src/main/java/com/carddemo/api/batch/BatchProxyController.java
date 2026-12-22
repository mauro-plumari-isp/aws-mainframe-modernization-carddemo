package com.carddemo.api.batch;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Forwards /api/batch/** to carddemo-batch /batch/** (admin only, see SecurityConfig). */
@RestController
public class BatchProxyController {

    private final BatchClient batch;

    public BatchProxyController(BatchClient batch) {
        this.batch = batch;
    }

    @RequestMapping("/api/batch/**")
    public ResponseEntity<String> proxy(HttpServletRequest request, @RequestBody(required = false) String body) {
        String path = request.getRequestURI().substring(request.getContextPath().length() + "/api".length());
        String query = request.getQueryString();
        ResponseEntity<String> response = batch.exchange(HttpMethod.valueOf(request.getMethod()),
                query == null ? path : path + "?" + query, body);
        return ResponseEntity.status(response.getStatusCode()).contentType(MediaType.APPLICATION_JSON)
                .body(response.getBody());
    }
}
