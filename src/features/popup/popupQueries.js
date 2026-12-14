import { ref, toValue, watch } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import {
  API,
  getMyStatus,
  getPopup,
  getPopups,
} from '@/shared/api/endpoints.js';
import { ApiError } from '@/shared/api/http.js';
import { PAGE_SIZE } from '@/shared/config.js';

// 팝업 목록과 상세의 조회 훅. queryKey에는 ref를 그대로 넣는다 (CLAUDE.md 규칙 11).
// 재시도는 queryClient 기본값(retryPolicy.shouldRetryQuery)을 따른다.
// 화면 조회(API-03·04)는 다시 조회하지 않고, 흐름 조회(API-06)는 알아서 다시 조회한다.

/**
 * 성공 응답의 code가 예상과 다르면 data의 모양을 믿지 않고 실패로 다룬다 (docs/04-resilience.md 12절).
 * @param {{ id: string, type: string }} api endpoints.js의 API 항목
 * @param {string} expectedCode
 */
const dataWithCode = (api, expectedCode) => (response) => {
  if (response.code === expectedCode) return response.data;
  if (import.meta.env.DEV) {
    console.warn('[popup] 예상과 다른 성공 응답', { apiId: api.id, code: response.code });
  }
  throw new ApiError({
    kind: 'http',
    status: response.status,
    code: response.code,
    apiId: api.id,
    requestType: api.type,
  });
};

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
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const usePopupDetail = (popupId) => useQuery({
  queryKey: ['popup', popupId],
  queryFn: ({ signal }) => getPopup(toValue(popupId), { signal })
    .then(dataWithCode(API.POPUP_DETAIL, 'POPUP_DETAIL')),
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

/**
 * 화면 조회가 실패해 "불러오지 못했어요"를 보여준 뒤, 다시 시도하는 동안에도 그 안내를 남긴다.
 * vue-query는 다시 조회를 시작하면 실패 상태를 지우므로, 그대로 두면 응답이 올 때까지 빈 화면이 된다.
 * 받은 내용이 생기면 지운다.
 * @param {{ isError: import('vue').Ref<boolean>, data: import('vue').Ref<unknown> }} query
 *   useQuery의 결과
 * @returns {import('vue').Ref<boolean>}
 */
export const useLoadFailed = ({ isError, data }) => {
  const failed = ref(isError.value);
  watch(isError, (value) => {
    if (value) failed.value = true;
  });
  watch(data, (value) => {
    if (value !== undefined) failed.value = false;
  });
  return failed;
};
