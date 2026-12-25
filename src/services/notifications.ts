import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { NotificationAdapter } from "../core/reminderCore";

const CHANNEL="emoremind-reminders";
export const notificationAdapter:NotificationAdapter={
  async schedule(task,requestPermission){
    if(Platform.OS==="web")return {status:"foreground-only"};
    if(!task.dueAt||new Date(task.dueAt).getTime()<=Date.now())return {status:"failed"};
    if(Platform.OS==="android"){
      await Notifications.setNotificationChannelAsync(CHANNEL,{name:"EmoRemind reminders",importance:Notifications.AndroidImportance.HIGH});
    }
    let {granted}=await Notifications.getPermissionsAsync();
    if(!granted&&requestPermission)({granted}=await Notifications.requestPermissionsAsync());
    if(!granted)return {status:"denied"};
    const id=await Notifications.scheduleNotificationAsync({
      content:{title:"EmoRemind",body:task.title,data:{emoremind:true,taskId:task.id,dueAt:task.dueAt},sound:"default"},
      trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(task.dueAt),...(Platform.OS==="android"?{channelId:CHANNEL}:{})},
    });
    return {status:"scheduled",id};
  },
  async cancel(id){if(Platform.OS!=="web")await Notifications.cancelScheduledNotificationAsync(id);},
  async list(){
    if(Platform.OS==="web")return [];
    const all=await Notifications.getAllScheduledNotificationsAsync();
    return all.filter(n=>n.content.data?.emoremind===true).map(n=>({id:n.identifier,taskId:String(n.content.data?.taskId),dueAt:String(n.content.data?.dueAt)}));
  }
};
if(Platform.OS!=="web"){
  Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
}
