import { toValue } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { API, getMyReservations } from '@/shared/api/endpoints.js';
import { dataWithCode } from '@/shared/api/queryData.js';
import { PAGE_SIZE } from '@/shared/config.js';

// 마이페이지의 조회 훅. queryKey에는 ref를 그대로 넣는다 (CLAUDE.md 규칙 11).
// 화면 조회(API-14)라 자동으로 다시 조회하지 않는다 (queryClient 기본값).

/**
 * API-14 내 예약 목록. 다음 페이지를 받는 동안 보던 페이지를 그대로 보여준다.
 * @param {import('vue').MaybeRefOrGetter<number>} page 1부터 (주소의 ?page=)
 */
export const useMyReservations = (page) => useQuery({
  queryKey: ['my-reservations', page],
  queryFn: ({ signal }) => getMyReservations(
    { page: toValue(page) - 1, size: PAGE_SIZE },
    { signal },
  ).then(dataWithCode(API.MY_RESERVATIONS, 'MY_RESERVATION_LIST')),
  placeholderData: keepPreviousData,
});
