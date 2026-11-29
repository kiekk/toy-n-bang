package com.nbang.nbangapi.interfaces.api.snapshot

import com.nbang.nbangapi.application.snapshot.request.PaymentUpdateRequest
import com.nbang.nbangapi.application.snapshot.request.SnapshotCreateRequest
import com.nbang.nbangapi.support.E2ETest
import org.junit.jupiter.api.DisplayName
import org.junit.jupiter.api.Test
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

class SettlementSnapshotControllerTest : E2ETest() {

    private val payload = "c1.ZY4xi8JAEIX_irx6AlnXGNxaEBv-wLKlrYin1xxCRARBGwshiIGASiwEPfWKgL8"

    @Test
    @DisplayName("로그인 없이 정산 스냅샷을 만들고 코드로 조회할 수 있다")
    fun createAndFind() {
        // given & when
        val code = createSnapshot(payload)

        // then
        mockMvc.perform(get("/api/shared/snapshots/$code"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.code").value(code))
            .andExpect(jsonPath("$.payload").value(payload))
            .andExpect(jsonPath("$.paidKeys.length()").value(0))
    }

    @Test
    @DisplayName("스냅샷 코드는 10자리이고 만들 때마다 다르다")
    fun codeIsUnique() {
        // when
        val first = createSnapshot(payload)
        val second = createSnapshot(payload)

        // then
        assert(first.length == 10)
        assert(first != second)
    }

    @Test
    @DisplayName("형식이 올바르지 않은 정산 내용은 400을 반환한다")
    fun createWithInvalidPayload() {
        postWithoutAuth("/api/shared/snapshots", SnapshotCreateRequest("<script>alert(1)</script>"))
            .andExpect(status().isBadRequest)
    }

    @Test
    @DisplayName("너무 긴 정산 내용은 400을 반환한다")
    fun createWithTooLongPayload() {
        postWithoutAuth("/api/shared/snapshots", SnapshotCreateRequest("c1." + "a".repeat(20_001)))
            .andExpect(status().isBadRequest)
    }

    @Test
    @DisplayName("존재하지 않는 코드를 조회하면 404를 반환한다")
    fun findNotFound() {
        mockMvc.perform(get("/api/shared/snapshots/nope123456"))
            .andExpect(status().isNotFound)
            .andExpect(jsonPath("$.meta.errorCode").value("SNAPSHOT_NOT_FOUND"))
    }

    @Test
    @DisplayName("송금 항목을 보냄으로 표시하면 다음 조회에 반영된다")
    fun markPaid() {
        // given
        val code = createSnapshot(payload)

        // when
        putPaid(code, "2-0", true)
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.paidKeys[0]").value("2-0"))
        putPaid(code, "1-0", true).andExpect(status().isOk)

        // then
        mockMvc.perform(get("/api/shared/snapshots/$code"))
            .andExpect(jsonPath("$.paidKeys.length()").value(2))
            .andExpect(jsonPath("$.paidKeys[0]").value("1-0"))
            .andExpect(jsonPath("$.paidKeys[1]").value("2-0"))
    }

    @Test
    @DisplayName("같은 항목을 두 번 표시해도 한 번만 기록되고, 취소하면 사라진다")
    fun markPaidTwiceAndCancel() {
        // given
        val code = createSnapshot(payload)
        putPaid(code, "2-0", true)
        putPaid(code, "2-0", true)
            .andExpect(jsonPath("$.paidKeys.length()").value(1))

        // when & then
        putPaid(code, "2-0", false)
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.paidKeys.length()").value(0))
    }

    @Test
    @DisplayName("형식이 올바르지 않은 송금 항목은 400을 반환한다")
    fun markPaidWithInvalidKey() {
        val code = createSnapshot(payload)

        putPaid(code, "abc", true)
            .andExpect(status().isBadRequest)
    }

    @Test
    @DisplayName("존재하지 않는 스냅샷의 송금 항목을 바꾸면 404를 반환한다")
    fun markPaidNotFound() {
        putPaid("nope123456", "2-0", true)
            .andExpect(status().isNotFound)
    }

    private fun createSnapshot(payload: String): String {
        val body = postWithoutAuth("/api/shared/snapshots", SnapshotCreateRequest(payload))
            .andExpect(status().isCreated)
            .andReturn().response.contentAsString
        return objectMapper.readTree(body).get("code").asString()
    }

    private fun postWithoutAuth(url: String, body: Any): ResultActions =
        mockMvc.perform(
            post(url).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body))
        )

    private fun putPaid(code: String, key: String, paid: Boolean): ResultActions =
        mockMvc.perform(
            put("/api/shared/snapshots/$code/payments/$key")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(PaymentUpdateRequest(paid)))
        )
}
