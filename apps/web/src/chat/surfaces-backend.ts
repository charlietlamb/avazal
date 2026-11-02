import { createContext, use } from "react";
import {
  addBookmark,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchPins,
  fetchTabTitles,
  fileHref,
  removeBookmark,
} from "@/chat/surfaces-api";
import { connectSlackCanvas } from "@/documents/document-sync-api";
import {
  commentOnTask,
  createTask,
  fetchTaskComments,
  fetchTasks,
  fetchTaskView,
  saveTaskView,
  updateTask,
} from "@/tasks/tasks-api";

export const API_SURFACES_BACKEND = {
  addBookmark,
  commentOnTask,
  connectCanvas: connectSlackCanvas,
  createTask,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchPins,
  fetchTabTitles,
  fetchTaskComments,
  fetchTasks,
  fetchTaskView,
  fileHref,
  removeBookmark,
  saveTaskView,
  updateTask,
};

export type SurfacesBackend = typeof API_SURFACES_BACKEND;

export const SurfacesBackendContext =
  createContext<SurfacesBackend>(API_SURFACES_BACKEND);

export const useSurfacesBackend = () => use(SurfacesBackendContext);
