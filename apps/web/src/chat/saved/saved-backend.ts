import { createContext, use } from "react";
import {
  deleteDraft,
  deleteLater,
  fetchActivityDone,
  fetchDrafts,
  fetchLater,
  fetchPreferences,
  fetchSent,
  markActivityDone,
  saveDraft,
  saveLater,
  setPreferences,
  undoActivityDone,
} from "@/chat/api/saved-api";

export const API_SAVED_BACKEND = {
  deleteDraft,
  deleteLater,
  fetchActivityDone,
  fetchDrafts,
  fetchLater,
  fetchPreferences,
  fetchSent,
  markActivityDone,
  saveDraft,
  saveLater,
  setPreferences,
  undoActivityDone,
};

export type SavedBackend = typeof API_SAVED_BACKEND;

export const SavedBackendContext =
  createContext<SavedBackend>(API_SAVED_BACKEND);

export const useSavedBackend = () => use(SavedBackendContext);
