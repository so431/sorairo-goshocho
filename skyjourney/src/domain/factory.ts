import type { Booking, Dataset, Segment } from './types';
import { SCHEMA_VERSION } from './types';
import { JAL_GROUP_CARRIERS } from './defaults';
import { newId, nowIso, todayLocal } from './util';

export function newBooking(dataset: Dataset, patch: Partial<Booking> = {}): Booking {
  const t = nowIso();
  return {
    id: newId('bk'), createdAt: t, updatedAt: t, schemaVersion: SCHEMA_VERSION, dataset,
    reservedAt: todayLocal(), fare: 0, payments: [], allocation: 'equal', manualAllocation: {},
    purpose: 'shugyo', memo: '', ...patch,
  };
}

export function newSegment(bookingId: string, dataset: Dataset, patch: Partial<Segment> = {}): Segment {
  const t = nowIso();
  const carrier = patch.operatingCarrier ?? 'JL';
  return {
    id: newId('sg'), createdAt: t, updatedAt: t, schemaVersion: SCHEMA_VERSION, dataset,
    bookingId, flightDate: todayLocal(), flightNo: '', marketingCarrier: 'JL', operatingCarrier: carrier,
    origin: 'FUK', destination: 'HND', departureTime: '', arrivalTime: '',
    cabin: 'economy', fareType: '', segmentMiles: null, plannedFop: 0, plannedMiles: 0,
    actualFop: null, actualMiles: null, jalGroup: JAL_GROUP_CARRIERS.includes(carrier), countEligible: true,
    status: 'booked', refundAmount: 0, cancelFee: 0, memo: '',
    ...patch,
  };
}

/* ---- 状態の切り替え（どれも新しいオブジェクトを返す。日付による自動変更はしない） ---- */

export function confirmSegment(s: Segment, actualFop: number, actualMiles: number, date = todayLocal()): Segment {
  return { ...s, status: 'confirmed', actualFop: Math.max(0, Math.round(actualFop)), actualMiles: Math.max(0, Math.round(actualMiles)), confirmedAt: date };
}
export function markFlown(s: Segment): Segment { return { ...s, status: 'flown' }; }
export function revertToBooked(s: Segment): Segment {
  return { ...s, status: 'booked', actualFop: null, actualMiles: null, confirmedAt: undefined, cancelFee: 0, refundAmount: 0 };
}
export function cancelSegment(s: Segment, fee: number): Segment {
  return { ...s, status: 'cancelled', cancelFee: Math.max(0, Math.round(fee)), actualFop: null, actualMiles: null };
}
export function markIrregular(s: Segment, refund: number): Segment {
  return { ...s, status: 'irregular', refundAmount: Math.max(0, Math.round(refund)), actualFop: null, actualMiles: null };
}

/** 往路をコピーして出発地・到着地を入れ替えた復路を作る */
export function reverseOf(s: Segment, patch: Partial<Segment> = {}): Segment {
  const fresh = newSegment(s.bookingId, s.dataset);
  return {
    ...s, id: fresh.id, createdAt: fresh.createdAt, updatedAt: fresh.updatedAt,
    origin: s.destination, destination: s.origin, flightNo: '',
    departureTime: '', arrivalTime: '', status: 'booked', actualFop: null, actualMiles: null, confirmedAt: undefined,
    refundAmount: 0, cancelFee: 0, ...patch,
  };
}
