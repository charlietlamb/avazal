import { createContext, use } from "react";
import {
  actOnConversation,
  createChannel,
  fetchChannelDirectory,
  fetchConversationMembers,
  fetchDirectoryMembers,
  fetchProfile,
  fetchUsergroups,
  inviteMembers,
  openDirectMessage,
  removeMember,
  resolveMembers,
  searchChat,
  setMyDnd,
  setMyPhoto,
  setMyPresence,
  setMyProfile,
  setMyStatus,
  updateConversation,
  writeUsergroup,
} from "@/chat/api/directory-api";

export const API_DIRECTORY_BACKEND = {
  actOnConversation,
  createChannel,
  fetchChannelDirectory,
  fetchConversationMembers,
  fetchDirectoryMembers,
  fetchProfile,
  fetchUsergroups,
  inviteMembers,
  openDirectMessage,
  removeMember,
  resolveMembers,
  searchChat,
  setMyDnd,
  setMyPhoto,
  setMyPresence,
  setMyProfile,
  setMyStatus,
  updateConversation,
  writeUsergroup,
};

export type DirectoryBackend = typeof API_DIRECTORY_BACKEND;

export const DirectoryBackendContext = createContext<DirectoryBackend>(
  API_DIRECTORY_BACKEND
);

export const useDirectoryBackend = () => use(DirectoryBackendContext);
