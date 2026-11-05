import { createContext, use } from "react";
import {
  addBookmark,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchTabTitles,
  fileHref,
  removeBookmark,
} from "@/chat/surfaces-api";
import { connectSlackCanvas } from "@/documents/document-sync-api";
import {
  canWriteSlackViews,
  writeSlackListView,
} from "@/tasks/desktop-list-views";
import {
  commentThroughDesktop,
  readTaskCommentThread,
} from "@/tasks/desktop-task-comments";
import {
  commentOnTask,
  createTask,
  fetchTaskComments,
  fetchTasks,
  fetchTaskView,
  postTaskCommentThread,
  saveTaskView,
  updateTask,
} from "@/tasks/tasks-api";

export const API_SURFACES_BACKEND = {
  addBookmark,
  canWriteSlackViews,
  commentOnTask,
  commentThroughDesktop,
  connectCanvas: connectSlackCanvas,
  createTask,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchTabTitles,
  fetchTaskComments,
  fetchTasks,
  fetchTaskView,
  fileHref,
  postTaskCommentThread,
  readTaskCommentThread,
  removeBookmark,
  saveTaskView,
  updateTask,
  writeSlackListView,
};

export type SurfacesBackend = typeof API_SURFACES_BACKEND;

export const SurfacesBackendContext =
  createContext<SurfacesBackend>(API_SURFACES_BACKEND);

export const useSurfacesBackend = () => use(SurfacesBackendContext);
