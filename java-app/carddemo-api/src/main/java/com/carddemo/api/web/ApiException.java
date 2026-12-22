package com.carddemo.api.web;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Carries a COBOL WS-MESSAGE text and the screen field that receives the cursor (MOVE -1 TO xxxL). */
@Getter
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String field;

    public ApiException(HttpStatus status, String message, String field) {
        super(message);
        this.status = status;
        this.field = field;
    }

    public static ApiException badRequest(String message, String field) {
        return new ApiException(HttpStatus.BAD_REQUEST, message, field);
    }

    public static ApiException notFound(String message, String field) {
        return new ApiException(HttpStatus.NOT_FOUND, message, field);
    }

    public static ApiException conflict(String message, String field) {
        return new ApiException(HttpStatus.CONFLICT, message, field);
    }
}
