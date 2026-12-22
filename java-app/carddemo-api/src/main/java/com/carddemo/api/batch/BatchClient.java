package com.carddemo.api.batch;

import com.carddemo.api.config.CardDemoProperties;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** HTTP client for carddemo-batch (replaces the JCL internal reader / TDQ JOBS submission). */
@Component
public class BatchClient {

    private final RestClient client;

    public BatchClient(CardDemoProperties properties, RestClient.Builder builder) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(600_000);
        this.client = builder.baseUrl(properties.batch().url()).requestFactory(factory).build();
    }

    public ResponseEntity<String> exchange(HttpMethod method, String pathAndQuery, String body) {
        RestClient.RequestBodySpec spec = client.method(method).uri(pathAndQuery);
        if (body != null && !body.isEmpty()) {
            spec.contentType(MediaType.APPLICATION_JSON).body(body);
        }
        return spec.retrieve()
                .onStatus(HttpStatusCode::isError, (req, res) -> { })
                .toEntity(String.class);
    }
}
