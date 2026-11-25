package com.csrflab.monitoring;

import com.csrflab.inspector.SecurityEventRepository;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"lab", "test"})
class MonitoringAndTestManagementTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SecurityEventRepository securityEventRepository;

    @Test
    void recordsSimulationMonitoringComparisonAndExportsTestEvidence() throws Exception {
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"alice\",\"password\":\"Password123!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        MockHttpSession alice = (MockHttpSession) loginRes.getRequest().getSession(false);

        MvcResult csrfRes = mockMvc.perform(get("/api/auth/csrf").session(alice)).andReturn();
        String csrf = JsonPath.read(csrfRes.getResponse().getContentAsString(), "$.token");

        // Create simulation
        MvcResult simRes = mockMvc.perform(post("/api/simulations")
                        .session(alice)
                        .header("X-CSRF-TOKEN", csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"victimAccountNumber\":\"ACC-ALICE-001\",\"targetAccountNumber\":\"ACC-MALLORY-001\",\"amount\":50.00,\"attackVector\":\"form-post\",\"targetMode\":\"VULNERABLE\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        Integer simId = JsonPath.read(simRes.getResponse().getContentAsString(), "$.id");

        // Execute vulnerable transfer simulating attack from 127.0.0.1:5174
        MvcResult attackRes = mockMvc.perform(post("/api/lab/vulnerable/transfer")
                        .session(alice)
                        .header("Origin", "http://127.0.0.1:5174")
                        .header("Sec-Fetch-Site", "cross-site")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "50.00"))
                .andExpect(status().isOk())
                .andReturn();
        Integer eventId = JsonPath.read(attackRes.getResponse().getContentAsString(), "$.securityEventId");

        // Evaluate simulation -> EXPLOITED
        mockMvc.perform(post("/api/simulations/" + simId + "/evaluate")
                        .session(alice)
                        .header("X-CSRF-TOKEN", csrf))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("EXPLOITED"));

        // Monitoring summary reflects real DB count
        long totalEvents = securityEventRepository.count();
        mockMvc.perform(get("/api/monitoring/summary").session(alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRequests").value((int) totalEvents));

        mockMvc.perform(get("/api/monitoring/comparison").session(alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());

        // Research & Test management endpoints
        mockMvc.perform(get("/api/research/topics"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mechanisms.length()").value(7));

        mockMvc.perform(get("/api/tests/cases").session(alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(15));

        mockMvc.perform(post("/api/tests/runs")
                        .session(alice)
                        .header("X-CSRF-TOKEN", csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"testId\":\"TC01\",\"securityEventId\":" + eventId + ",\"actualHttpStatus\":200,\"status\":\"PASS\",\"browserEnvironment\":\"MockMvc\",\"evidenceNotes\":\"Verified\"}"))
                .andExpect(status().isCreated());

        MvcResult exportRes = mockMvc.perform(get("/api/tests/export?format=markdown").session(alice))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(exportRes.getResponse().getContentAsString()).contains("TC01");
    }
}
