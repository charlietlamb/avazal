import { createContext, use } from "react";
import {
  addBookmark,
  createSurface,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchTabTitles,
  fileHref,
  removeBookmark,
} from "@/chat/api/surfaces-api";
import { connectSlackCanvas } from "@/documents/api/document-sync-api";
import {
  attachTaskFiles,
  commentOnTask,
  createTask,
  deleteTask,
  fetchTaskComments,
  fetchTasks,
  fetchTaskView,
  postTaskCommentThread,
  saveTaskView,
  setArchived,
  setMergeRule,
  updateTask,
} from "@/tasks/api/tasks-api";
import {
  commentThroughDesktop,
  readTaskCommentThread,
} from "@/tasks/links/desktop-task-comments";
import {
  canWriteSlackViews,
  writeSlackListView,
} from "@/tasks/views/desktop-list-views";

export const API_SURFACES_BACKEND = {
  addBookmark,
  attachTaskFiles,
  canWriteSlackViews,
  commentOnTask,
  commentThroughDesktop,
  connectCanvas: connectSlackCanvas,
  createSurface,
  createTask,
  deleteTask,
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
  setArchived,
  setMergeRule,
  updateTask,
  writeSlackListView,
};

export type SurfacesBackend = typeof API_SURFACES_BACKEND;

export const SurfacesBackendContext =
  createContext<SurfacesBackend>(API_SURFACES_BACKEND);

export const useSurfacesBackend = () => use(SurfacesBackendContext);
