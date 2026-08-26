import { useCallback, useEffect, useRef, useState } from 'react'
import {
  countMembers,
  fetchDirectoryByExpiry,
  fetchDirectoryPage,
  type DirectoryFilter,
  type DirectorySort,
} from '../services/members.service'
import { prefetchPhotoUrls } from '../services/photos.service'
import type { DirectoryRow } from '../types'

export interface DirectoryQuery {
  search: string
  filter: DirectoryFilter
  sort: DirectorySort
}

interface DirectoryState {
  rows: DirectoryRow[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  /** Members matching the search term, any status (from a HEAD count). */
  total: number | null
}

/**
 * Server-side member directory.
 *
 * Never pulls the whole table into the browser: it streams the members table
 * (or the expiry-ordered memberships stream for expiry sort) in chunks and
 * only keeps what the filter requires, page by page, with "load more".
 */
export function useMembersDirectory(query: DirectoryQuery) {
  const [state, setState] = useState<DirectoryState>({
    rows: [],
    loading: true,
    loadingMore: false,
    error: null,
    hasMore: true,
    total: null,
  })

  const cursorRef = useRef(0)
  const seenIdsRef = useRef<Set<string>>(new Set())
  const generationRef = useRef(0)

  const load = useCallback(
    async (generation: number, initial: boolean) => {
      if (initial) {
        setState((s) => ({ ...s, loading: true, error: null }))
      } else {
        setState((s) => ({ ...s, loadingMore: true, error: null }))
      }

      const result =
        query.sort === 'expiry'
          ? await fetchDirectoryByExpiry({
              search: query.search,
              filter: query.filter,
              cursor: cursorRef.current,
              seenIds: seenIdsRef.current,
            })
          : await fetchDirectoryPage({
              search: query.search,
              filter: query.filter,
              sort: query.sort,
              cursor: cursorRef.current,
            })

      if (generation !== generationRef.current) return // stale — a newer query owns state

      if (result.error || !result.data) {
        setState((s) => ({
          ...s,
          loading: false,
          loadingMore: false,
          error: result.error ?? 'Unable to load members. Please try again.',
        }))
        return
      }

      cursorRef.current = result.data.cursor
      const seenIds = (result.data as { seenIds?: string[] }).seenIds
      if (seenIds) {
        seenIdsRef.current = new Set([...seenIdsRef.current, ...seenIds])
      }

      setState((s) => {
        // Dedupe in the merge guards against any overlap between chunks.
        const existing = new Set(s.rows.map((r) => r.member.id))
        const merged = [...s.rows, ...result.data.rows.filter((r) => !existing.has(r.member.id))]
        return {
          ...s,
          rows: merged,
          loading: false,
          loadingMore: false,
          hasMore: !result.data.exhausted,
        }
      })

      // Warm signed photo URLs for the newly visible rows (private bucket).
      void prefetchPhotoUrls(
        result.data.rows
          .map((r) => r.member.photo_url)
          .filter((p): p is string => Boolean(p)),
      )
    },
    [query],
  )

  // Reset and reload whenever the query (search/filter/sort) changes.
  useEffect(() => {
    const generation = ++generationRef.current
    cursorRef.current = 0
    seenIdsRef.current = new Set()
    setState((s) => ({ ...s, rows: [], hasMore: true, total: null }))
    void load(generation, true)

    void countMembers(query.search).then((total) => {
      if (generationRef.current === generation) {
        setState((s) => ({ ...s, total }))
      }
    })
  }, [load, query.search])

  const loadMore = useCallback(() => {
    if (state.loading || state.loadingMore || !state.hasMore) return
    void load(generationRef.current, false)
  }, [load, state.loading, state.loadingMore, state.hasMore])

  const refresh = useCallback(() => {
    const generation = ++generationRef.current
    cursorRef.current = 0
    seenIdsRef.current = new Set()
    setState((s) => ({ ...s, rows: [], hasMore: true }))
    void load(generation, true)
  }, [load])

  return { ...state, loadMore, refresh }
}
