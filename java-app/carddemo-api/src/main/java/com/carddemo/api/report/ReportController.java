package com.carddemo.api.report;

import static com.carddemo.api.cobol.CobolEdits.isBlank;

import com.carddemo.api.batch.BatchClient;
import com.carddemo.api.cobol.CobolEdits;
import com.carddemo.api.web.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** CORPT00C – submits the TRANREPT job (CBTRN03C) for a monthly, yearly or custom date range. */
@RestController
@RequestMapping("/api/reports")
public class ReportController {

    public record ReportRequest(String reportType, String startDate, String endDate, String confirm) {
    }

    private final BatchClient batch;
    private final ObjectMapper objectMapper;

    public ReportController(BatchClient batch, ObjectMapper objectMapper) {
        this.batch = batch;
        this.objectMapper = objectMapper;
    }

    @PostMapping
    public ResponseEntity<String> submit(@RequestBody ReportRequest r) throws JsonProcessingException {
        String type = r.reportType() == null ? "" : r.reportType().trim().toUpperCase(Locale.ROOT);
        LocalDate today = LocalDate.now();
        LocalDate start;
        LocalDate end;
        String name;
        switch (type) {
            case "MONTHLY" -> {
                name = "Monthly";
                start = today.withDayOfMonth(1);
                end = YearMonth.from(today).atEndOfMonth();
            }
            case "YEARLY" -> {
                name = "Yearly";
                start = today.withDayOfYear(1);
                end = LocalDate.of(today.getYear(), 12, 31);
            }
            case "CUSTOM" -> {
                name = "Custom";
                start = customDate(r.startDate(), "Start Date", "startDate");
                end = customDate(r.endDate(), "End Date", "endDate");
            }
            default -> throw ApiException.badRequest("Select a report type to print report...", "reportType");
        }
        String confirm = r.confirm() == null ? "" : r.confirm().trim();
        if (confirm.isEmpty()) {
            throw ApiException.badRequest("Please confirm to print the " + name + " report...", "confirm");
        }
        if (!confirm.equalsIgnoreCase("Y") && !confirm.equalsIgnoreCase("N")) {
            throw ApiException.badRequest("\"" + confirm + "\" is not a valid value to confirm...", "confirm");
        }
        if (confirm.equalsIgnoreCase("N")) {
            throw ApiException.badRequest("Please confirm to print the " + name + " report...", "confirm");
        }
        String body = objectMapper.writeValueAsString(Map.of("parameters",
                Map.of("startDate", start.toString(), "endDate", end.toString())));
        ResponseEntity<String> response = batch.exchange(HttpMethod.POST, "/batch/jobs/TRANREPT", body);
        if (response.getStatusCode().is2xxSuccessful()) {
            var node = objectMapper.readTree(response.getBody());
            if (node.isObject()) {
                ((com.fasterxml.jackson.databind.node.ObjectNode) node)
                        .put("message", name + " report submitted for printing ...");
            }
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(objectMapper.writeValueAsString(node));
        }
        return ResponseEntity.status(response.getStatusCode()).contentType(MediaType.APPLICATION_JSON)
                .body(response.getBody());
    }

    @GetMapping
    public ResponseEntity<String> list() {
        ResponseEntity<String> response = batch.exchange(HttpMethod.GET, "/batch/jobs/executions?jobName=TRANREPT", null);
        return ResponseEntity.status(response.getStatusCode()).contentType(MediaType.APPLICATION_JSON)
                .body(response.getBody());
    }

    private static LocalDate customDate(String value, String label, String field) {
        if (isBlank(value)) {
            throw ApiException.badRequest(label + " - Year can NOT be empty...", field);
        }
        String[] p = value.trim().split("-", -1);
        if (p.length != 3) {
            throw ApiException.badRequest(label + " - Not a valid date...", field);
        }
        if (!CobolEdits.isNumeric(p[1]) || Integer.parseInt(p[1]) > 12) {
            throw ApiException.badRequest(label + " - Not a valid Month...", field);
        }
        if (!CobolEdits.isNumeric(p[2]) || Integer.parseInt(p[2]) > 31) {
            throw ApiException.badRequest(label + " - Not a valid Day...", field);
        }
        if (!CobolEdits.isNumeric(p[0]) || p[0].length() != 4) {
            throw ApiException.badRequest(label + " - Not a valid Year...", field);
        }
        LocalDate date = CobolEdits.parseIsoDate(value.trim());
        if (date == null) {
            throw ApiException.badRequest(label + " - Not a valid date...", field);
        }
        return date;
    }
}
