/**
 * @fileoverview Friends management page for the Focusly application.
 * Displays friend requests and friends list with accept/reject functionality
 * and navigation to friend profiles.
 * @module app/friends/page
 */

"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/utils/apiError";
import { FriendsHeader } from "@/app/(app)/friends/_components/FriendsHeader";
import { UserSearch } from "@/app/(app)/friends/_components/UserSearch";
import { PendingRequests } from "@/app/(app)/friends/_components/PendingRequests";
import { FriendsList } from "@/app/(app)/friends/_components/FriendsList";
import { ROUTES } from "@/constants";
import { API_DYNAMIC_ROUTES, API_ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { DeleteConfirmationModal } from "@/components/shared/DeleteConfirmationModal";
import { useAppToast } from "@/hooks/useAppToast";

interface User {
  id: string;
  username: string | null;
  avatar_url?: string | null;
}

/**
 * Represents a friend relationship between users.
 * @interface Friend
 */
interface Friend {
  /** Unique friendship identifier */
  id: string;
  /** ID of the user who sent the request */
  sender_id: string;
  /** ID of the user who received the request */
  receiver_id: string;
  /** Current status of the friend request */
  status: "pending" | "accepted" | "rejected";
  /** Timestamp when the request was created */
  created_at: string;
  /** Information about the sender */
  sender: {
    username: string | null;
    avatar_url: string | null;
  } | null;
  /** Information about the receiver */
  receiver: {
    username: string | null;
    avatar_url: string | null;
  } | null;
}

export default function FriendsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { actionSuccess, actionError } = useAppToast();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pendingRequests, setPendingRequests] = useState<Friend[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingRequests, setProcessingRequests] = useState<Set<string>>(
    new Set(),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  /** Friendship waiting for a confirmation before it is removed */
  const [friendToRemove, setFriendToRemove] = useState<string | null>(null);
  /** Friends and pending requests: no need to offer "Add Friend" again */
  const [relatedUserIds, setRelatedUserIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (status === "loading") return;

    if (!session) {
      router.push(ROUTES.SIGN_IN);
      return;
    }

    fetchFriends();
    fetchPendingRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, status, router]);

  const fetchFriends = async () => {
    try {
      const response = await fetch(API_ROUTES.FRIENDS);
      if (!response.ok) {
        throw new Error("Failed to fetch friends");
      }
      const responseData = await response.json();
      // Extract friends array from the API response wrapper
      const data: Friend[] = responseData.data || [];
      setRelatedUserIds(
        new Set(
          data
            .filter((friend) => friend.status !== "rejected")
            .flatMap((friend) => [friend.sender_id, friend.receiver_id]),
        ),
      );
      // Filter to only accepted friends
      const acceptedFriends = data.filter(
        (friend) => friend.status === "accepted",
      );
      setFriends(acceptedFriends);
    } catch (err) {
      console.error("Error fetching friends:", err);
      actionError("Failed to load your friends. Please reload the page.");
    }
  };

  const fetchPendingRequests = async () => {
    try {
      // For now, we'll fetch all friend relationships and filter client-side
      // In a real app, you'd want a separate endpoint for pending requests
      const response = await fetch(API_ROUTES.FRIENDS);
      if (!response.ok) {
        throw new Error("Failed to fetch friend requests");
      }
      const responseData = await response.json();
      // Extract friends array from the API response wrapper
      const data: Friend[] = responseData.data || [];
      const userId = session?.user?.id;
      const pending = data.filter(
        (friend) =>
          friend.status === "pending" && friend.receiver_id === userId,
      );
      setPendingRequests(pending);
    } catch (err) {
      console.error("Error fetching pending requests:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    setProcessingRequests((prev) => {
      const newSet = new Set(prev);
      newSet.add(requestId);
      return newSet;
    });
    try {
      const response = await fetch(API_DYNAMIC_ROUTES.FRIEND_BY_ID(requestId), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "accept" }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to accept friend request"));
      }

      // Refresh data
      await Promise.all([fetchFriends(), fetchPendingRequests()]);
    } catch (err) {
      actionError(err, "Failed to accept friend request.");
    } finally {
      setProcessingRequests((prev) => {
        const newSet = new Set(prev);
        newSet.delete(requestId);
        return newSet;
      });
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    setProcessingRequests((prev) => {
      const newSet = new Set(prev);
      newSet.add(requestId);
      return newSet;
    });
    try {
      const response = await fetch(API_DYNAMIC_ROUTES.FRIEND_BY_ID(requestId), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "reject" }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to reject friend request"));
      }

      // Refresh data
      await Promise.all([fetchFriends(), fetchPendingRequests()]);
    } catch (err) {
      actionError(err, "Failed to reject friend request.");
    } finally {
      setProcessingRequests((prev) => {
        const newSet = new Set(prev);
        newSet.delete(requestId);
        return newSet;
      });
    }
  };

  // Search once the typing pauses, and only keep the latest answer
  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) return;

    let isLatest = true;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(API_DYNAMIC_ROUTES.USERS_SEARCH(query));
        if (!response.ok) {
          throw new Error(
            await readApiError(response, "Failed to search users"),
          );
        }
        const { data } = await response.json();
        if (isLatest) setSearchResults(data || []);
      } catch (err) {
        if (isLatest) {
          setSearchResults([]);
          actionError(err, "Failed to search users.");
        }
      } finally {
        if (isLatest) setSearching(false);
      }
    }, 300);

    return () => {
      isLatest = false;
      clearTimeout(timer);
    };
  }, [searchQuery, actionError]);

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    setSearching(query.trim().length > 0);
    if (!query.trim()) setSearchResults([]);
  };

  const handleSendFriendRequest = async (userId: string) => {
    try {
      const response = await fetch(API_ROUTES.FRIENDS, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ receiver_id: userId }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to send friend request"));
      }

      // Remove from search results
      setRelatedUserIds((prev) => new Set(prev).add(userId));
      actionSuccess("Friend request sent.");
    } catch (err) {
      actionError(err, "Failed to send friend request.");
    }
  };

  const handleRemoveFriend = async (friendshipId: string) => {
    try {
      const response = await fetch(
        API_DYNAMIC_ROUTES.FRIEND_BY_ID(friendshipId),
        {
          method: "DELETE",
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to remove friend"));
      }

      // Refresh friends list
      await fetchFriends();
    } catch (err) {
      actionError(err, "Failed to remove friend.");
    }
  };

  if (status === "loading" || loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading friends" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <FriendsHeader />

      <div className="space-y-6">
        <UserSearch
          searchQuery={searchQuery}
          searching={searching}
          searchResults={searchResults.filter(
            (user) => !relatedUserIds.has(user.id),
          )}
          onSearchChange={handleSearchChange}
          onSendFriendRequest={handleSendFriendRequest}
        />

        <PendingRequests
          requests={pendingRequests}
          processingRequests={processingRequests}
          onAccept={handleAcceptRequest}
          onReject={handleRejectRequest}
        />

        <FriendsList
          friends={friends}
          currentUserId={session?.user?.id}
          onRemoveFriend={setFriendToRemove}
        />
      </div>

      <DeleteConfirmationModal
        isOpen={friendToRemove !== null}
        onClose={() => setFriendToRemove(null)}
        onConfirm={() => {
          if (friendToRemove) handleRemoveFriend(friendToRemove);
          setFriendToRemove(null);
        }}
        title="Remove Friend"
        description="Are you sure you want to remove this friend?"
        consequence="You can send them a new friend request later."
        confirmLabel="Remove"
      />
    </div>
  );
}
