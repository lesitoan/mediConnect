export interface StaffNotification {
  id: string;
  userId: string;
  notificationType: string;
  title: string;
  content: string;
  referenceType: string | null;
  referenceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface StaffNotificationListData {
  items: StaffNotification[];
  unreadCount: number;
}

