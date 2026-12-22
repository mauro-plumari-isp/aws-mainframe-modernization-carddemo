package com.carddemo.batch.web;

import com.carddemo.batch.model.BatchExecutionDoc;
import com.carddemo.batch.model.BatchRejectDoc;
import com.carddemo.batch.model.BatchReportDoc;
import com.carddemo.batch.model.BatchStatementDoc;
import com.carddemo.batch.service.BatchJobService;
import com.carddemo.batch.service.BatchJobService.JobMetadata;
import com.carddemo.batch.service.BatchJobService.UnknownJobException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal REST API for CardDemo batch jobs (port 8081), proxied by carddemo-api at /api/batch/**.
 */
@RestController
@RequestMapping("/batch")
public class BatchController {

    private final BatchJobService service;

    public BatchController(BatchJobService service) {
        this.service = service;
    }

    public record LaunchRequest(Map<String, Object> parameters) {
    }

    @GetMapping("/jobs")
    public List<JobMetadata> listJobs() {
        return service.listJobs();
    }

    @PostMapping("/jobs/{jobName}")
    public BatchExecutionDoc launchJob(@PathVariable String jobName,
                                       @RequestBody(required = false) LaunchRequest request) {
        Map<String, Object> params = request != null && request.parameters() != null
                ? request.parameters()
                : Map.of();
        return service.launchJob(jobName, params);
    }

    @GetMapping("/jobs/executions")
    public List<BatchExecutionDoc> listExecutions(@RequestParam(required = false) String jobName) {
        return service.listExecutions(jobName);
    }

    @GetMapping("/jobs/executions/{executionId}")
    public ResponseEntity<?> getExecution(@PathVariable String executionId) {
        return service.getExecution(executionId)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> notFound("Execution not found: " + executionId, "executionId"));
    }

    @GetMapping("/statements")
    public List<BatchStatementDoc> listStatements(@RequestParam(required = false) Long acctId,
                                                  @RequestParam(required = false) String executionId) {
        return service.listStatements(acctId, executionId);
    }

    @GetMapping("/rejects")
    public List<BatchRejectDoc> listRejects(@RequestParam(required = false) String executionId) {
        return service.listRejects(executionId);
    }

    @GetMapping("/reports/{executionId}")
    public ResponseEntity<?> getReport(@PathVariable String executionId) {
        return service.getReport(executionId)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> notFound("Report not found for execution: " + executionId, "executionId"));
    }

    @ExceptionHandler(UnknownJobException.class)
    public ResponseEntity<Map<String, Object>> handleUnknownJob(UnknownJobException ex) {
        return notFound(ex.getMessage(), "jobName");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleBadRequest(IllegalArgumentException ex) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", ex.getMessage());
        body.put("field", null);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(body);
    }

    private static ResponseEntity<Map<String, Object>> notFound(String message, String field) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", message);
        body.put("field", field);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(body);
    }
}
