package com.nbang.nbangapi.application.snapshot

import com.nbang.nbangapi.application.snapshot.response.SnapshotResponse
import com.nbang.nbangapi.domain.snapshot.SettlementSnapshotService
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
@Transactional(readOnly = true)
class SettlementSnapshotFacade(
    private val settlementSnapshotService: SettlementSnapshotService
) {
    @Transactional
    fun create(payload: String): SnapshotResponse {
        return SnapshotResponse.from(settlementSnapshotService.create(payload))
    }

    fun find(code: String): SnapshotResponse {
        return SnapshotResponse.from(settlementSnapshotService.findByCode(code))
    }

    @Transactional
    fun setPaid(code: String, paymentKey: String, paid: Boolean): SnapshotResponse {
        return SnapshotResponse.from(settlementSnapshotService.setPaid(code, paymentKey, paid))
    }
}
