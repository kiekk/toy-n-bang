package com.nbang.nbangapi.application.snapshot.response

import com.nbang.nbangapi.domain.snapshot.SettlementSnapshot

data class SnapshotResponse(
    val code: String,
    val payload: String,
    val paidKeys: List<String>
) {
    companion object {
        fun from(snapshot: SettlementSnapshot) = SnapshotResponse(
            code = snapshot.code,
            payload = snapshot.payload,
            paidKeys = snapshot.paidKeys.toList()
        )
    }
}
