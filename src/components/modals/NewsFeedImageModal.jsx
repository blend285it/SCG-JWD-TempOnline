import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react'
import Modal from '../Modal'
import { deleteNewsFeedImage, saveNewsFeedImage } from '../../lib/newsFeed'

export default function NewsFeedImageModal({
  open,
  onClose,
  token,
  image,
  imageLoading = false,
  onChanged,
  onNotify,
}) {
  const inputRef = useRef(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false)
      setDragging(false)
    }
  }, [open])

  const uploadFile = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onNotify?.('Select an image file only.', 'warning')
      return
    }
    setSaving(true)
    try {
      await saveNewsFeedImage(token, file)
      await onChanged?.()
      onNotify?.('News Feed image updated.')
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : 'Unable to save the News Feed image.', 'warning')
    } finally {
      setSaving(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteNewsFeedImage(token)
      await onChanged?.()
      setConfirmDelete(false)
      onNotify?.('News Feed image deleted.')
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : 'Unable to delete the News Feed image.', 'warning')
    } finally {
      setDeleting(false)
    }
  }

  const footer = (
    <div className="flex items-center justify-between gap-3">
      <p className="text-[10px] text-slate-400">
        {image ? 'This image is shown in the home popup.' : 'No image is currently configured.'}
      </p>
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg border border-scada-border px-4 py-2 text-[11px] font-semibold text-slate-200 hover:bg-scada-card"
      >
        Close
      </button>
    </div>
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="News Feed image"
      subtitle="Upload, replace or remove the home popup image"
      icon={ImagePlus}
      size="max-w-3xl"
      footer={footer}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
        <section className="overflow-hidden rounded-xl border border-scada-border bg-scada-bg/40">
          <div className="flex h-72 items-center justify-center bg-slate-950/40">
            {imageLoading ? (
              <p className="text-xs text-slate-400">Loading image…</p>
            ) : image ? (
              <img src={image.src} alt={image.name} className="h-full w-full object-contain" />
            ) : (
              <div className="text-center text-slate-500">
                <ImagePlus className="mx-auto h-10 w-10 opacity-60" />
                <p className="mt-2 text-xs">No News Feed image</p>
              </div>
            )}
          </div>
          {image && (
            <div className="border-t border-scada-border px-3 py-2.5">
              <p className="truncate text-[11px] font-semibold text-slate-200">{image.name}</p>
            </div>
          )}
        </section>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              uploadFile(event.dataTransfer.files?.[0])
            }}
            disabled={saving}
            className={`flex min-h-32 w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 text-center transition ${
              dragging
                ? 'border-sky-400 bg-sky-500/10 text-sky-300'
                : 'border-scada-border bg-scada-bg/30 text-slate-300 hover:border-sky-500/70'
            }`}
          >
            <UploadCloud className="h-7 w-7" />
            <span className="mt-2 text-xs font-semibold">{saving ? 'Uploading…' : image ? 'Replace image' : 'Upload image'}</span>
            <span className="mt-1 text-[10px] text-slate-500">Click or drop an image here</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => uploadFile(event.target.files?.[0])}
          />

          {image && (
            confirmDelete ? (
              <div className="rounded-xl border border-red-400/30 bg-red-950/20 p-3">
                <p className="text-[11px] text-red-200">Remove this image from the News Feed?</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-60"
                  >
                    {deleting ? 'Deleting…' : 'Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-scada-border px-3 py-2 text-[10px] font-semibold text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-400/40 px-3 py-2 text-[10px] font-semibold text-red-300 hover:bg-red-950/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete image
              </button>
            )
          )}
        </div>
      </div>
    </Modal>
  )
}
