export type Page='home'|'chat'|'mood'|'analytics'|'sos'|'emergency'|'post-sos'|'techniques'|'reminders'|'resources'|'community'|'profile'|'privacy'|'admin'|'login'|'register'|'care';
export type User={id:string;email:string;display_name:string;role:'caregiver'|'dependent'|'admin';dark_mode?:boolean;font_scale?:number};
export type Mood={id:string;mood:number;stress:number;wellbeing:number|null;triggers:string[];created_at:string};
export type Alert={id:string;text:string;created_at:string};
export type Message={direction:'user'|'assistant'|'safety';text:string;source?:string;created_at?:string};
export type Resource={id:string;name:string;kind:string;council:string;phone:string|null;website:string|null;description:string;verified_at:string|null;active?:boolean};
export type Technique={id:string;title:string;minutes:number;time:string;steps:string[]};
