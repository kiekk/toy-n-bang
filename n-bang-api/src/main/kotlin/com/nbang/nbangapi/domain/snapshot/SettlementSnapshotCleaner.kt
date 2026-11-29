package com.nbang.nbangapi.domain.snapshot

import org.slf4j.LoggerFactory
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

/** 보관 기간이 지난 정산 스냅샷을 하루 한 번 지운다 */
@Component
class SettlementSnapshotCleaner(
    private val settlementSnapshotService: SettlementSnapshotService
) {
    private val log = LoggerFactory.getLogger(SettlementSnapshotCleaner::class.java)

    @Scheduled(cron = "0 0 4 * * *", zone = "Asia/Seoul")
    fun clean() {
        val deleted = settlementSnapshotService.deleteExpired()
        log.info("만료된 정산 스냅샷 {}건 삭제", deleted)
    }
}
