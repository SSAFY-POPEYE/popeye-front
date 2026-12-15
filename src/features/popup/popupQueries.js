import { toValue } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { API, getMyStatus, getPopups } from '@/shared/api/endpoints.js';
import { dataWithCode, popupDetailQuery } from '@/shared/api/queryData.js';
import { PAGE_SIZE } from '@/shared/config.js';

// 팝업 목록과 상세의 조회 훅. queryKey에는 ref를 그대로 넣는다 (CLAUDE.md 규칙 11).
// 재시도는 queryClient 기본값(retryPolicy.shouldRetryQuery)을 따른다.
// 화면 조회(API-03·04)는 다시 조회하지 않고, 흐름 조회(API-06)는 알아서 다시 조회한다.

// 목록과 상세 화면이 이 파일에서 함께 불러 쓴다. 예약 완료, 마이페이지도 쓰므로 shared에 있다
export { useLoadFailed } from '@/shared/ui/loadFailed.js';

/**
 * API-03 팝업 목록. 다음 페이지를 받는 동안 보던 페이지를 그대로 보여준다.
 * @param {import('vue').MaybeRefOrGetter<number>} page 1부터 (주소의 ?page=)
 */
export const usePopupList = (page) => useQuery({
  queryKey: ['popups', page],
  queryFn: ({ signal }) => getPopups({ page: toValue(page) - 1, size: PAGE_SIZE }, { signal })
    .then(dataWithCode(API.POPUP_LIST, 'POPUP_LIST')),
  placeholderData: keepPreviousData,
});

/**
 * API-04 팝업 상세. 탭으로 돌아올 때 다시 조회하지 않는다.
 * 오픈 직전에 탭을 오가는 사람이 많아도 요청이 몰리지 않게 한다. 서버 시각만 다시 맞춘다.
 * 머리말과 예약 화면도 같은 캐시를 쓴다 (shared/api/queryData.js).
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const usePopupDetail = (popupId) => useQuery({
  ...popupDetailQuery(popupId),
  refetchOnWindowFocus: false,
});

/**
 * API-06 이 팝업에서 내 상태. 팝업 상세에서는 "이미 예약함"을 알려고 한 번 부른다
 * (06-open-questions C-9). 응답 전체({ code, data })를 돌려준다. 키는 대기 화면과 같다.
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 * @param {import('vue').MaybeRefOrGetter<boolean>} enabled 로그인했고 상세를 받았을 때만
 */
export const useMyStatusOnDetail = (popupId, enabled) => useQuery({
  queryKey: ['me', popupId],
  queryFn: ({ signal }) => getMyStatus(toValue(popupId), { signal }),
  enabled,
  refetchOnWindowFocus: false,
});
