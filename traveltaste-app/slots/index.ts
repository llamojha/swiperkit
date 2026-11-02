import type { SwipeSlots } from "@swiperkit/ui";
import CardBack from "./CardBack";
import CardFace from "./CardFace";
import Results from "./Results";
import StatIcon from "./StatIcon";
import StateIcon from "./StateIcon";

export const slots: SwipeSlots = {
  cardFace: CardFace,
  cardBack: CardBack,
  statIcon: StatIcon,
  stateIcon: StateIcon,
  results: Results,
};
