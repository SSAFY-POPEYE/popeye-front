import { toValue } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { API, getReservation } from '@/shared/api/endpoints.js';
import { dataWithCode } from '@/shared/api/queryData.js';

// 예약 조회 훅. queryKey에는 ref를 그대로 넣는다 (CLAUDE.md 규칙 11).
// 화면 조회(API-13)라 자동으로 다시 조회하지 않는다 (queryClient 기본값, retryPolicy.shouldRetryQuery).

/**
 * API-13 예약 상세. 입장 토큰이 필요 없고, 예약 제한 시간이 끝나도 본인이 조회할 수 있다.
 * @param {import('vue').MaybeRefOrGetter<string>} reservationId
 */
export const useReservation = (reservationId) => useQuery({
  queryKey: ['reservation', reservationId],
  queryFn: ({ signal }) => getReservation(toValue(reservationId), { signal })
    .then(dataWithCode(API.RESERVATION_DETAIL, 'RESERVATION_DETAIL')),
});
