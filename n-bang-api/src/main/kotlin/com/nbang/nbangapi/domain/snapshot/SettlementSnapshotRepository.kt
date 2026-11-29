package com.nbang.nbangapi.domain.snapshot

interface SettlementSnapshotRepository {
    fun save(snapshot: SettlementSnapshot): SettlementSnapshot
    fun findByCode(code: String): SettlementSnapshot?
}
