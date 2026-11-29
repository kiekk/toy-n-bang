package com.nbang.nbangapi.domain.snapshot

import java.time.LocalDateTime

interface SettlementSnapshotRepository {
    fun save(snapshot: SettlementSnapshot): SettlementSnapshot
    fun findByCode(code: String): SettlementSnapshot?
    fun deleteCreatedBefore(threshold: LocalDateTime): Int
}
