
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Search,
  Menu,
  ChevronDown,
  Plus,
  Check,
  CheckCheck,
  Trash2,
  X,
  ExternalLink,
} from "lucide-react";

import { apiRequest } from "@/lib/api";
import { useOrganization } from "@/context/organization-context";
import { useTaskRealtime } from "@/hooks/use-task-realtime";

interface HeaderProps {
  onMenuClick: () => void;
}

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export default function Header({ onMenuClick }: HeaderProps) {
  const { selectedOrganization } = useOrganization();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const organizationId = selectedOrganization?.id;

  const basePath = organizationId
    ? `/organizations/${organizationId}/notifications`
    : null;

  const loadNotifications = useCallback(async () => {
    if (!basePath) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      const [notificationResult, countResult] = await Promise.all([
        apiRequest<{ notifications: Notification[]; count: number }>(
          basePath
        ),
        apiRequest<{ count: number }>(`${basePath}/unread-count`),
      ]);

      setNotifications(notificationResult.notifications ?? []);
      setUnreadCount(countResult.count ?? 0);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load notifications."
      );
    }
  }, [basePath]);

  // Refresh notifications immediately when task events arrive.
  useTaskRealtime({
    onTaskEvent: () => {
      void loadNotifications();
    },
  });

  // Initial load and fallback polling.
  useEffect(() => {
    void loadNotifications();

    const interval = window.setInterval(() => {
      void loadNotifications();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [loadNotifications]);

  const toggleNotifications = async () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);

    if (nextOpen) {
      setLoading(true);
      await loadNotifications();
      setLoading(false);
    }
  };

  const markAsRead = async (notificationId: string) => {
    if (!basePath) return;

    try {
      await apiRequest(
        `${basePath}/${notificationId}/read`,
        { method: "PATCH" }
      );

      setNotifications((current) =>
        current.map((notification) =>
          notification.id === notificationId
            ? { ...notification, readAt: new Date().toISOString() }
            : notification
        )
      );

      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to mark as read."
      );
    }
  };

  const markAllAsRead = async () => {
    if (!basePath || unreadCount === 0) return;

    try {
      await apiRequest(`${basePath}/read-all`, {
        method: "PATCH",
      });

      setNotifications((current) =>
        current.map((notification) => ({
          ...notification,
          readAt: notification.readAt ?? new Date().toISOString(),
        }))
      );

      setUnreadCount(0);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to mark notifications as read."
      );
    }
  };

  const removeNotification = async (notificationId: string) => {
    if (!basePath) return;

    try {
      await apiRequest(`${basePath}/${notificationId}`, {
        method: "DELETE",
      });

      const notification = notifications.find(
        (item) => item.id === notificationId
      );

      setNotifications((current) =>
        current.filter((item) => item.id !== notificationId)
      );

      if (notification && !notification.readAt) {
        setUnreadCount((current) => Math.max(0, current - 1));
      }

      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete notification."
      );
    }
  };

  const formatTime = (date: string) => {
    const notificationDate = new Date(date);

    if (Number.isNaN(notificationDate.getTime())) {
      return "";
    }

    return notificationDate.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-8">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div className="relative hidden sm:block">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            placeholder="Search anything..."
            aria-label="Search workspace"
            className="h-11 w-56 rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:bg-white md:w-72"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <button className="hidden items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:flex">
          <Plus size={17} />
          Create New
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => void toggleNotifications()}
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            aria-expanded={isOpen}
            className="relative rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100"
          >
            <Bell size={21} />

            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {isOpen && (
            <div className="absolute right-0 top-full z-50 mt-3 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Notifications
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {unreadCount} unread notification
                    {unreadCount !== 1 ? "s" : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={() => void markAllAsRead()}
                      title="Mark all as read"
                      aria-label="Mark all notifications as read"
                      className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"
                    >
                      <CheckCheck size={18} />
                    </button>
                  )}

                  <button
                    onClick={() => setIsOpen(false)}
                    aria-label="Close notifications"
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              <div className="max-h-[420px] overflow-y-auto">
                {loading && notifications.length === 0 && (
                  <div className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading notifications...
                  </div>
                )}

                {error && (
                  <div className="m-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                    {error}
                    <button
                      onClick={() => void loadNotifications()}
                      className="ml-2 font-semibold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!loading && notifications.length === 0 && !error && (
                  <div className="px-4 py-12 text-center">
                    <Bell
                      size={28}
                      className="mx-auto mb-3 text-slate-300"
                    />
                    <p className="text-sm font-semibold text-slate-700">
                      You&apos;re all caught up!
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      New notifications will appear here.
                    </p>
                  </div>
                )}

                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`group border-b border-slate-100 px-4 py-3 transition hover:bg-slate-50 ${
                      !notification.readAt ? "bg-indigo-50/40" : ""
                    }`}
                  >
                    <div className="flex gap-3">
                      <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
                        <Bell size={16} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-800">
                            {notification.title}
                          </p>

                          {!notification.readAt && (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                          )}
                        </div>

                        <p className="mt-1 text-xs leading-5 text-slate-600">
                          {notification.message}
                        </p>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">
                            {formatTime(notification.createdAt)}
                          </span>

                          <div className="flex items-center gap-1">
                            {notification.link && (
                              <Link
                                href={notification.link}
                                onClick={() => {
                                  if (!notification.readAt) {
                                    void markAsRead(notification.id);
                                  }
                                  setIsOpen(false);
                                }}
                                title="Open notification"
                                className="rounded-md p-1.5 text-indigo-600 hover:bg-indigo-100"
                              >
                                <ExternalLink size={15} />
                              </Link>
                            )}

                            {!notification.readAt && (
                              <button
                                onClick={() =>
                                  void markAsRead(notification.id)
                                }
                                title="Mark as read"
                                aria-label="Mark notification as read"
                                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"
                              >
                                <Check size={15} />
                              </button>
                            )}

                            <button
                              onClick={() =>
                                void removeNotification(notification.id)
                              }
                              title="Delete notification"
                              aria-label="Delete notification"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
                <p className="text-center text-[11px] text-slate-500">
                  Notifications refresh automatically and on live task events.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* User profile */}
        <button className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-slate-50">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
            LP
          </div>
          <div className="hidden text-left sm:block">
            <p className="text-sm font-semibold text-slate-800">
              Workspace Admin
            </p>
            <p className="text-xs text-slate-500">Administrator</p>
          </div>
          <ChevronDown
            size={16}
            className="hidden text-slate-400 sm:block"
          />
        </button>
      </div>
    </header>
  );
}
