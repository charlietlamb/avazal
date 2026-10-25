import { createContext, use } from "react";
import {
  deleteDraft,
  deleteLater,
  fetchDrafts,
  fetchLater,
  fetchPreferences,
  fetchSent,
  saveDraft,
  saveLater,
  setPreferences,
} from "@/chat/saved-api";

const API_SAVED_BACKEND = {
  deleteDraft,
  deleteLater,
  fetchDrafts,
  fetchLater,
  fetchPreferences,
  fetchSent,
  saveDraft,
  saveLater,
  setPreferences,
};

export type SavedBackend = typeof API_SAVED_BACKEND;

export const SavedBackendContext =
  createContext<SavedBackend>(API_SAVED_BACKEND);

export const useSavedBackend = () => use(SavedBackendContext);
