import React, { useLayoutEffect } from "react";
import { useAuth } from "@clerk/react";
import {
  setMovieMentorCreatorAuthState,
  clearMovieMentorCreatorAuthState,
} from "./MovieMentorCreatorAuthenticationTransport.js";

export default function MovieMentorCreatorAuthenticationBridge() {
  const { isLoaded, isSignedIn, sessionId, userId, getToken } = useAuth();

  useLayoutEffect(() => {
    setMovieMentorCreatorAuthState({ isLoaded, isSignedIn, sessionId, userId, getToken });
  }, [isLoaded, isSignedIn, sessionId, userId, getToken]);

  useLayoutEffect(() => () => clearMovieMentorCreatorAuthState(), []);

  return null;
}
