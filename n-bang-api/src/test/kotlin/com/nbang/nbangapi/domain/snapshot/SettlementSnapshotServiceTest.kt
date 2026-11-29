package com.nbang.nbangapi.domain.snapshot

import com.nbang.nbangapi.support.IntegrationTest
import com.nbang.nbangapi.support.error.CoreException
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.DisplayName
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import java.time.LocalDateTime

class SettlementSnapshotServiceTest @Autowired constructor(
    private val settlementSnapshotService: SettlementSnapshotService
) : IntegrationTest() {

    @Test
    @DisplayName("보관 기간이 지난 스냅샷은 송금 표시와 함께 삭제된다")
    fun deleteExpired() {
        // given
        val snapshot = settlementSnapshotService.create("c1.abc")
        settlementSnapshotService.setPaid(snapshot.code, "1-0", true)
        val afterRetention = LocalDateTime.now().plusDays(SettlementSnapshotService.RETENTION_DAYS + 1)

        // when
        val deleted = settlementSnapshotService.deleteExpired(afterRetention)

        // then
        assertThat(deleted).isEqualTo(1)
        assertThatThrownBy { settlementSnapshotService.findByCode(snapshot.code) }
            .isInstanceOf(CoreException::class.java)
    }

    @Test
    @DisplayName("보관 기간이 지나지 않은 스냅샷은 삭제되지 않는다")
    fun keepNotExpired() {
        // given
        val snapshot = settlementSnapshotService.create("c1.abc")
        val beforeRetention = LocalDateTime.now().plusDays(SettlementSnapshotService.RETENTION_DAYS - 1)

        // when
        val deleted = settlementSnapshotService.deleteExpired(beforeRetention)

        // then
        assertThat(deleted).isEqualTo(0)
        assertThat(settlementSnapshotService.findByCode(snapshot.code).payload).isEqualTo("c1.abc")
    }
}
