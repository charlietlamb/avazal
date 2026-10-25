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
  setMyPresence,
  setMyProfile,
  setMyStatus,
  updateConversation,
} from "@/chat/directory-api";

const API_DIRECTORY_BACKEND = {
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
  setMyPresence,
  setMyProfile,
  setMyStatus,
  updateConversation,
};

export type DirectoryBackend = typeof API_DIRECTORY_BACKEND;

export const DirectoryBackendContext = createContext<DirectoryBackend>(
  API_DIRECTORY_BACKEND
);

export const useDirectoryBackend = () => use(DirectoryBackendContext);
