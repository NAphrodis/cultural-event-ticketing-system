export interface EventImage {
  src: string;
  alt: string;
}

export const DEFAULT_EVENT_IMAGE: EventImage = {
  src: "/images/events/default-event.jpg",
  alt: "Rwandan cultural performance",
};

export const EVENT_IMAGES: Record<string, EventImage> = {
  "e0000000-0000-4000-8000-000000000001": {
    src: "/images/events/kigali-cultural-heritage.jpg",
    alt: "Traditional Rwandan cultural dance performance",
  },

  "e0000000-0000-4000-8000-000000000002": {
    src: "/images/events/intore-dance.jpg",
    alt: "Intore traditional dance performance in Rwanda",
  },

  "e0000000-0000-4000-8000-000000000003": {
    src: "/images/events/traditional-music.jpg",
    alt: "Traditional Rwandan musical instrument",
  },

  "e0000000-0000-4000-8000-000000000004": {
    src: "/images/events/cultural-food.jpg",
    alt: "Traditional Rwandan food",
  },

  "e0000000-0000-4000-8000-000000000005": {
    src: "/images/events/imigongo-art.jpg",
    alt: "Traditional Rwandan Imigongo artwork",
  },

  "e0000000-0000-4000-8000-000000000006": {
    src: "/images/events/traditional-wedding.jpg",
    alt: "Traditional Rwandan wedding dance",
  },

  "e0000000-0000-4000-8000-000000000007": {
    src: "/images/events/storytelling.jpg",
    alt: "Inanga, a traditional Rwandan musical instrument",
  },

  "e0000000-0000-4000-8000-000000000008": {
    src: "/images/events/drumming-dance.jpg",
    alt: "Traditional Rwandan drums",
  },

  "e0000000-0000-4000-8000-000000000009": {
    src: "/images/events/traditional-crafts.jpg",
    alt: "Traditional Rwandan basket weaving",
  },

  "e0000000-0000-4000-8000-000000000010": {
    src: "/images/events/heritage-exhibition.jpg",
    alt: "Traditional Rwandan cultural exhibition hut",
  },
};

export function getEventImage(eventId: string): EventImage {
  return EVENT_IMAGES[eventId] ?? DEFAULT_EVENT_IMAGE;
}