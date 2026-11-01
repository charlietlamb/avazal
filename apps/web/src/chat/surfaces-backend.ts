import { createContext, use } from "react";
import {
  addBookmark,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchList,
  fetchPins,
  fetchTabTitles,
  fileHref,
  removeBookmark,
  updateListItem,
} from "@/chat/surfaces-api";
import { connectSlackCanvas } from "@/documents/document-sync-api";

export const API_SURFACES_BACKEND = {
  addBookmark,
  connectCanvas: connectSlackCanvas,
  editBookmark,
  fetchBookmarks,
  fetchCanvas,
  fetchConversationFiles,
  fetchFiles,
  fetchHuddles,
  fetchList,
  fetchPins,
  fetchTabTitles,
  fileHref,
  removeBookmark,
  updateListItem,
};

export type SurfacesBackend = typeof API_SURFACES_BACKEND;

export const SurfacesBackendContext =
  createContext<SurfacesBackend>(API_SURFACES_BACKEND);

export const useSurfacesBackend = () => use(SurfacesBackendContext);
