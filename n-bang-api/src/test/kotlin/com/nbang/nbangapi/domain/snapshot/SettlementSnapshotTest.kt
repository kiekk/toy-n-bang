package com.nbang.nbangapi.domain.snapshot

import com.nbang.nbangapi.support.error.CoreException
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.DisplayName
import org.junit.jupiter.api.Test

class SettlementSnapshotTest {

    private fun snapshot() = SettlementSnapshot(code = "abcdefghij", payload = "u1.abc")

    @Test
    @DisplayName("압축 여부 접두사와 base64url 문자로 된 내용만 받는다")
    fun payloadFormat() {
        assertThat(SettlementSnapshot(code = "abcdefghij", payload = "c1.aZ09_-").payload).isEqualTo("c1.aZ09_-")
        listOf("", "c1.", "x1.abc", "c1.abc def", "c1.abc=").forEach { invalid ->
            assertThatThrownBy { SettlementSnapshot(code = "abcdefghij", payload = invalid) }
                .isInstanceOf(CoreException::class.java)
        }
    }

    @Test
    @DisplayName("송금 표시는 최대 개수까지만 추가할 수 있고, 이미 있는 항목은 다시 표시할 수 있다")
    fun paymentLimit() {
        // given
        val snapshot = snapshot()
        repeat(SettlementSnapshot.MAX_PAYMENTS) { snapshot.setPaid("$it-0", true) }

        // when & then
        assertThatThrownBy { snapshot.setPaid("999-1", true) }.isInstanceOf(CoreException::class.java)
        snapshot.setPaid("0-0", true)
        assertThat(snapshot.paidKeys).hasSize(SettlementSnapshot.MAX_PAYMENTS)
    }

    @Test
    @DisplayName("표시하지 않은 항목을 취소해도 오류가 나지 않는다")
    fun cancelUnmarked() {
        val snapshot = snapshot()

        snapshot.setPaid("1-0", false)

        assertThat(snapshot.paidKeys).isEmpty()
    }
}
