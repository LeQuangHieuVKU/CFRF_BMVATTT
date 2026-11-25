package com.csrflab.lab;

import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

@Component
public class LabPayloadParser {

    private final ObjectMapper objectMapper;

    public LabPayloadParser(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public record TransferInput(String fromAccountNumber, String toAccountNumber, BigDecimal amount, String note) {}

    public TransferInput parse(HttpServletRequest request) {
        String from = request.getParameter("fromAccountNumber");
        String to = request.getParameter("toAccountNumber");
        String amtStr = request.getParameter("amount");
        String note = request.getParameter("note");

        if (from != null || to != null || amtStr != null) {
            return buildInput(from, to, amtStr, note);
        }

        try {
            byte[] rawBytes = request.getInputStream().readAllBytes();
            String body = new String(rawBytes, StandardCharsets.UTF_8).trim();
            if (body.isEmpty()) {
                throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Transfer payload is empty.");
            }
            if (body.startsWith("{")) {
                @SuppressWarnings("unchecked")
                Map<String, Object> json = objectMapper.readValue(body, Map.class);
                return buildInput(
                        str(json.get("fromAccountNumber")),
                        str(json.get("toAccountNumber")),
                        str(json.get("amount")),
                        str(json.get("note"))
                );
            }
            Map<String, String> kv = parseKeyValueBody(body);
            return buildInput(
                    kv.get("fromAccountNumber"),
                    kv.get("toAccountNumber"),
                    kv.get("amount"),
                    kv.get("note")
            );
        } catch (IOException ex) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Unable to parse request payload.");
        }
    }

    private static Map<String, String> parseKeyValueBody(String body) {
        Map<String, String> map = new HashMap<>();
        String normalized = body.replace("\r\n", "&").replace("\n", "&");
        for (String pair : normalized.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                String k = URLDecoder.decode(pair.substring(0, eq).trim(), StandardCharsets.UTF_8);
                String v = URLDecoder.decode(pair.substring(eq + 1).trim(), StandardCharsets.UTF_8);
                map.put(k, v);
            }
        }
        return map;
    }

    private static TransferInput buildInput(String from, String to, String amtStr, String note) {
        if (from == null || from.isBlank() || to == null || to.isBlank() || amtStr == null || amtStr.isBlank()) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST",
                    "fromAccountNumber, toAccountNumber, and amount are required.");
        }
        try {
            return new TransferInput(from.trim(), to.trim(), new BigDecimal(amtStr.trim()), note);
        } catch (NumberFormatException ex) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Invalid decimal amount.");
        }
    }

    private static String str(Object o) {
        return o == null ? null : String.valueOf(o);
    }
}
