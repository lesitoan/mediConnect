import { baseApi } from "@/lib/redux/baseApi";
import type {
  StaffNotification,
  StaffNotificationListData,
} from "../types/notificationTypes";

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyNotifications: builder.query<
      StaffNotificationListData,
      { page?: number; limit?: number } | void
    >({
      query: (params) => ({
        url: "/me/notifications",
        method: "GET",
        params: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 20,
        },
      }),
      transformResponse: (response: ApiResponse<StaffNotificationListData>) =>
        response.data,
      providesTags: ["NOTIFICATIONS"],
    }),
    markNotificationRead: builder.mutation<StaffNotification, string>({
      query: (id) => ({
        url: `/me/notifications/${encodeURIComponent(id)}/read`,
        method: "POST",
      }),
      transformResponse: (response: ApiResponse<StaffNotification>) =>
        response.data,
      invalidatesTags: ["NOTIFICATIONS"],
    }),
    markAllNotificationsRead: builder.mutation<
      { updatedCount: number; unreadCount: number },
      void
    >({
      query: () => ({
        url: "/me/notifications/read-all",
        method: "POST",
      }),
      transformResponse: (
        response: ApiResponse<{ updatedCount: number; unreadCount: number }>,
      ) => response.data,
      invalidatesTags: ["NOTIFICATIONS"],
    }),
  }),
});

export const {
  useGetMyNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationsApi;

