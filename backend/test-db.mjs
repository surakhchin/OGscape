// In-memory adapter for the exact commands used by the presence handler.
export function testDb(){
  const rows=new Map()
  function conflict(){
    throw Object.assign(Error('conditional write'),{name:'ConditionalCheckFailedException'})
  }
  return {rows,async send(command){
    const q=command.input
    const id=(q.Key??q.Item).connectionId.S
    const row=rows.get(id)
    switch(command.constructor.name){
      case 'GetItemCommand': return {Item:structuredClone(row)}
      case 'PutItemCommand':
        if(q.ConditionExpression&&row?.revision.N!==q.ExpressionAttributeValues?.[':old'].N)conflict()
        rows.set(id,q.Item)
        return {}
      case 'UpdateItemCommand': {
        const room=q.ExpressionAttributeValues[':room']
        if(!row||row.lobby&&row.lobby.S!==room.S)conflict()
        row.lobby=room
        return {}
      }
      case 'DeleteItemCommand':
        rows.delete(id)
        return {Attributes:row}
      default: throw Error('Unexpected command '+command.constructor.name)
    }
  }}
}
