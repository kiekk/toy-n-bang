package com.nbang.nbangapi.interfaces.api.snapshot

import com.nbang.nbangapi.application.snapshot.SettlementSnapshotFacade
import com.nbang.nbangapi.application.snapshot.request.PaymentUpdateRequest
import com.nbang.nbangapi.application.snapshot.request.SnapshotCreateRequest
import com.nbang.nbangapi.application.snapshot.response.SnapshotResponse
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

/** 로그인 없이 쓰는 정산 공유 API. 링크(code)를 아는 사람은 누구나 조회하고 송금 표시를 바꿀 수 있다. */
@RestController
@RequestMapping("/api/shared/snapshots")
class SettlementSnapshotController(
    private val settlementSnapshotFacade: SettlementSnapshotFacade
) {
    @PostMapping
    fun create(@RequestBody request: SnapshotCreateRequest): ResponseEntity<SnapshotResponse> {
        val response = settlementSnapshotFacade.create(request.payload)
        return ResponseEntity.status(HttpStatus.CREATED).body(response)
    }

    @GetMapping("/{code}")
    fun find(@PathVariable code: String): ResponseEntity<SnapshotResponse> {
        return ResponseEntity.ok(settlementSnapshotFacade.find(code))
    }

    @PutMapping("/{code}/payments/{paymentKey}")
    fun setPaid(
        @PathVariable code: String,
        @PathVariable paymentKey: String,
        @RequestBody request: PaymentUpdateRequest
    ): ResponseEntity<SnapshotResponse> {
        return ResponseEntity.ok(settlementSnapshotFacade.setPaid(code, paymentKey, request.paid))
    }
}
