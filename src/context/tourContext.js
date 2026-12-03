import { createContext, useContext } from 'react';

export const TourContext = createContext(() => {});
export const useStartTour = () => useContext(TourContext);
