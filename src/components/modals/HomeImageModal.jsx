import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

export default function HomeImageModal({ open, images, loading, onClose }) {
  const [selectedIndex, setSelectedIndex] = useState(0)

  useEffect(() => {
    setSelectedIndex((current) => Math.min(current, Math.max(images.length - 1, 0)))
  }, [images.length])

  const canShow = open && !loading && images.length > 0

  useEffect(() => {
    if (!canShow) return undefined

    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
      if (images.length > 1 && event.key === 'ArrowRight') {
        setSelectedIndex((current) => (current + 1) % images.length)
      }
      if (images.length > 1 && event.key === 'ArrowLeft') {
        setSelectedIndex((current) => (current - 1 + images.length) % images.length)
      }
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [canShow, images.length, onClose])

  if (!canShow) return null

  const selectedImage = images[selectedIndex]
  const showNextImage = () => {
    if (images.length > 1) {
      setSelectedIndex((current) => (current + 1) % images.length)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-1 sm:p-2"
      onClick={onClose}
      role="presentation"
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          showNextImage()
        }}
        aria-label={
          images.length > 1
            ? `Show next image. Current image ${selectedIndex + 1} of ${images.length}`
            : selectedImage.name
        }
        className="flex max-h-full max-w-full items-center justify-center bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <img
          src={selectedImage.src}
          alt={selectedImage.name}
          className="max-h-[98vh] max-w-[98vw] object-contain"
        />
      </button>
    </div>,
    document.body,
  )
}
