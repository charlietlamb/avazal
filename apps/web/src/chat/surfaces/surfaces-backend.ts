import { createContext, use } from "react";
import {
  addBookmark,
  createSurface,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchCanvasComments,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchTabTitles,
  fileHref,
  removeBookmark,
  startCanvasComment,
} from "@/chat/api/surfaces-api";
import { connectSlackCanvas } from "@/documents/api/document-sync-api";
import { readCanvasComments } from "@/documents/canvas/comments/desktop-canvas-comments";
import { canAskSlack } from "@/lib/desktop/ask-slack";
import { fetchAgentChoices, pickAgent } from "@/tasks/api/agent-api";
import { setSlackArchived } from "@/tasks/api/desktop-item-archive";
import {
  createSlackColumn,
  deleteSlackColumn,
  renameSlackColumn,
} from "@/tasks/api/desktop-list-columns";
import {
  createField,
  deleteField,
  setFieldViews,
  syncFieldToSlack,
  updateField,
} from "@/tasks/api/fields-api";
import {
  attachTaskFiles,
  commentOnTask,
  createTask,
  deleteTask,
  fetchTaskComments,
  fetchTasks,
  fetchTaskView,
  fetchTodoActivity,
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
import { writeSlackListView } from "@/tasks/views/desktop-list-views";

export const API_SURFACES_BACKEND = {
  addBookmark,
  attachTaskFiles,
  canAskSlack,
  commentOnTask,
  commentThroughDesktop,
  connectCanvas: connectSlackCanvas,
  createField,
  createSlackColumn,
  createSurface,
  createTask,
  deleteField,
  deleteSlackColumn,
  deleteTask,
  editBookmark,
  fetchAgentChoices,
  fetchBookmarks,
  fetchCanvas,
  fetchCanvasComments,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchTabTitles,
  fetchTaskComments,
  fetchTasks,
  fetchTodoActivity,
  fetchTaskView,
  fileHref,
  pickAgent,
  postTaskCommentThread,
  readCanvasComments,
  readTaskCommentThread,
  removeBookmark,
  renameSlackColumn,
  saveTaskView,
  setArchived,
  setFieldViews,
  setMergeRule,
  setSlackArchived,
  startCanvasComment,
  syncFieldToSlack,
  updateField,
  updateTask,
  writeSlackListView,
};

export type SurfacesBackend = typeof API_SURFACES_BACKEND;

export const SurfacesBackendContext =
  createContext<SurfacesBackend>(API_SURFACES_BACKEND);

export const useSurfacesBackend = () => use(SurfacesBackendContext);
